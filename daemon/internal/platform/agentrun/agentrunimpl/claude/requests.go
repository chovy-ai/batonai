package claude

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// claudeRequest is an unanswered can_use_tool request.
type claudeRequest struct {
	ref        string
	input      json.RawMessage
	question   bool
	responding bool
	suggest    json.RawMessage   // permission_suggestions, applied when the user allows for the session
	texts      map[string]string // Question.ID to question text, for AskUserQuestion answers
}

type claudeQuestion struct {
	Question    string `json:"question"`
	Header      string `json:"header"`
	MultiSelect bool   `json:"multiSelect"`
	Options     []struct {
		Label       string `json:"label"`
		Description string `json:"description"`
	} `json:"options"`
}

// onControlRequest turns can_use_tool into interaction.requested. Other requests from the CLI, such
// as MCP elicitation, are declined.
func (c *claudeConn) onControlRequest(id string, raw json.RawMessage) {
	var r struct {
		Subtype   string          `json:"subtype"`
		ToolName  string          `json:"tool_name"`
		Input     json.RawMessage `json:"input"`
		ToolUseID string          `json:"tool_use_id"`
		Reason    string          `json:"description"`
		Blocked   string          `json:"blocked_path"`
		Suggest   json.RawMessage `json:"permission_suggestions"`
	}
	if err := json.Unmarshal(raw, &r); err != nil || r.Subtype != "can_use_tool" {
		if replyErr := c.reply(id, map[string]any{"subtype": "error", "request_id": id, "error": "unsupported request"}); replyErr != nil {
			c.logger.Warn("reject claude control request", "subtype", r.Subtype, "error", replyErr)
		}
		return
	}
	interactionID := c.newEventID("interaction")
	if interactionID == "" {
		if err := c.reply(id, map[string]any{"subtype": "error", "request_id": id, "error": "generate interaction ID"}); err != nil {
			c.logger.Warn("reject claude control request without an interaction ID", "error", err)
		}
		return
	}
	req := &claudeRequest{ref: id, input: r.Input, suggest: r.Suggest}
	out := &agentrun.Interaction{
		ID: interactionID, Kind: agentrun.InteractionApproval, Status: agentrun.InteractionPending, ItemID: c.toolItemID(r.ToolUseID),
	}
	if r.ToolName == "AskUserQuestion" {
		req.question, out.Kind = true, agentrun.InteractionQuestion
		out.Questions, req.texts = claudeQuestions(r.Input)
	} else {
		out.Approval = &agentrun.Approval{Tool: r.ToolName, Reason: r.Reason, Input: r.Input}
		var in struct {
			Command  string `json:"command"`
			FilePath string `json:"file_path"`
		}
		if json.Unmarshal(r.Input, &in) == nil {
			out.Approval.Command = in.Command
			for _, p := range []string{in.FilePath, r.Blocked} {
				if p != "" {
					out.Approval.Paths = append(out.Approval.Paths, p)
				}
			}
		}
	}
	c.mu.Lock()
	c.interactions[interactionID] = req
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: out})
}

func claudeQuestions(input json.RawMessage) ([]agentrun.Question, map[string]string) {
	var in struct {
		Questions []claudeQuestion `json:"questions"`
	}
	if json.Unmarshal(input, &in) != nil {
		in.Questions = nil // an unexpected shape yields a request with no questions
	}
	questions := make([]agentrun.Question, 0, len(in.Questions))
	texts := make(map[string]string, len(in.Questions))
	for i, q := range in.Questions {
		id := fmt.Sprintf("q%d", i+1)
		texts[id] = q.Question
		out := agentrun.Question{ID: id, Header: q.Header, Text: q.Question, MultiSelect: q.MultiSelect, AllowOther: true}
		for _, o := range q.Options {
			out.Options = append(out.Options, agentrun.Option{Label: o.Label, Description: o.Description})
		}
		questions = append(questions, out)
	}
	return questions, texts
}

// Respond implements adapter.Conn. Answers to AskUserQuestion go back in updatedInput.answers, keyed by
// question text; multiple selections are joined with ", " as Claude Code's own UI does.
func (c *claudeConn) Respond(_ context.Context, interactionID string, r agentrun.Response) error {
	c.mu.Lock()
	req := c.interactions[interactionID]
	if req == nil || req.responding {
		c.mu.Unlock()
		return fmt.Errorf("%w: interaction %q is not open", agentrun.ErrInvalid, interactionID)
	}
	kind := agentrun.InteractionApproval
	if req.question {
		kind = agentrun.InteractionQuestion
	}
	if !kind.Accepts(r.Status) {
		c.mu.Unlock()
		return fmt.Errorf("%w: invalid status %q for %s", agentrun.ErrInvalid, r.Status, kind)
	}
	req.responding = true
	c.mu.Unlock()
	decision := map[string]any{"behavior": "deny", "message": denyMessage(r.Msg)}
	if r.Status == agentrun.InteractionApproved || req.question {
		if r.Status == agentrun.InteractionCancelled {
			r.Answers = nil
		}
		decision = allowDecision(req, &r)
	}
	if err := c.reply(req.ref, map[string]any{"subtype": "success", "request_id": req.ref, "response": decision}); err != nil {
		c.mu.Lock()
		req.responding = false
		c.mu.Unlock()
		return err
	}
	c.mu.Lock()
	open := c.interactions[interactionID] == req
	delete(c.interactions, interactionID)
	c.mu.Unlock()
	if !open {
		return nil // the provider withdrew the interaction while the response was in flight
	}
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionResolved, Interaction: &agentrun.Interaction{ID: interactionID, Kind: kind, Status: r.Status}})
	return nil
}

// allowDecision builds the can_use_tool allow response; question answers are keyed by the
// question text, as AskUserQuestion expects.
func allowDecision(req *claudeRequest, r *agentrun.Response) map[string]any {
	input := map[string]any{}
	if json.Unmarshal(req.input, &input) != nil {
		input = map[string]any{} // non-object input is passed back empty
	}
	if req.question {
		answers := make(map[string]string, len(r.Answers))
		for id, values := range r.Answers {
			if text, ok := req.texts[id]; ok {
				answers[text] = strings.Join(values, ", ")
			}
		}
		input["answers"] = answers
	}
	decision := map[string]any{"behavior": "allow", "updatedInput": input}
	if r.Scope == agentrun.ScopeSession && !req.question && len(req.suggest) > 0 {
		decision["updatedPermissions"] = req.suggest
	}
	return decision
}

func (c *claudeConn) reply(ref string, response map[string]any) error {
	if err := c.child.Write(map[string]any{"type": "control_response", "response": response}); err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: fmt.Errorf("reply to claude control request %q: %w", ref, err)}
	}
	return nil
}

func denyMessage(m string) string {
	if m == "" {
		return "The user denied this action."
	}
	return m
}

func (c *claudeConn) withdraw(ref string) {
	c.mu.Lock()
	var interaction *agentrun.Interaction
	for id, req := range c.interactions {
		if req.ref != ref {
			continue
		}
		kind := agentrun.InteractionApproval
		if req.question {
			kind = agentrun.InteractionQuestion
		}
		interaction = &agentrun.Interaction{ID: id, Kind: kind, Status: agentrun.InteractionCancelled}
		delete(c.interactions, id)
		break
	}
	c.mu.Unlock()
	if interaction != nil {
		c.emit(&agentrun.Event{Type: agentrun.EventInteractionResolved, Interaction: interaction})
	}
}

func (c *claudeConn) newEventID(object string) string {
	id, err := c.adapter.ids.New()
	if err != nil {
		c.logger.Error("generate claude event ID", "kind", object, "error", err)
		return ""
	}
	return id.String()
}

func (c *claudeConn) toolItemID(ref string) string {
	if ref == "" {
		return ""
	}
	if id := c.turn.toolIDs[ref]; id != "" {
		return id
	}
	id := c.newEventID("item")
	if id != "" {
		c.turn.toolIDs[ref] = id
	}
	return id
}

func claudeToolItem(b *claudeBlock) *agentrun.Item {
	item := &agentrun.Item{Status: agentrun.ItemInProgress}
	var in struct {
		Command      string `json:"command"`
		FilePath     string `json:"file_path"`
		NotebookPath string `json:"notebook_path"`
	}
	switch b.Name {
	case "Bash":
		if json.Unmarshal(b.Input, &in) != nil || in.Command == "" {
			return nil
		}
		item.Kind, item.Command, item.Input = agentrun.ItemCommand, in.Command, b.Input
	case "Edit", "MultiEdit", "Write", "NotebookEdit":
		if err := json.Unmarshal(b.Input, &in); err != nil {
			return nil
		}
		path := in.FilePath
		if path == "" {
			path = in.NotebookPath
		}
		changes := []agentrun.FileEdit{}
		if path != "" {
			kind := agentrun.FileUpdate
			if b.Name == "Write" {
				kind = agentrun.FileAdd
			}
			changes = append(changes, agentrun.FileEdit{Path: path, Kind: kind})
		}
		item.Kind, item.Changes = agentrun.ItemFileChange, &changes
	default:
		if b.Name == "" {
			return nil
		}
		item.Kind, item.Input = agentrun.ItemToolCall, b.Input
		item.Server, item.Tool = claudeToolName(b.Name)
	}
	return item
}

func claudeToolName(name string) (server, tool string) {
	rest, ok := strings.CutPrefix(name, "mcp__")
	if !ok {
		return "", name
	}
	server, tool, ok = strings.Cut(rest, "__")
	if !ok || server == "" || tool == "" {
		return "", name
	}
	return server, tool
}

// claudeContent builds the user message content: plain text, or blocks when images are attached.
// Other attachments are referenced by path so the agent can read them with its own tools.
func claudeContent(in *agentrun.Input) (any, error) {
	if len(in.Attachments) == 0 {
		return in.Text, nil
	}
	blocks := []map[string]any{}
	var refs []string
	for _, a := range in.Attachments {
		if !strings.HasPrefix(a.MimeType, "image/") {
			refs = append(refs, a.Path)
			continue
		}
		data, err := os.ReadFile(a.Path)
		if err != nil {
			return nil, fmt.Errorf("%w: read attachment: %w", agentrun.ErrInvalid, err)
		}
		blocks = append(blocks, map[string]any{"type": "image", "source": map[string]any{
			"type": "base64", "media_type": a.MimeType, "data": base64.StdEncoding.EncodeToString(data),
		}})
	}
	text := in.Text
	if len(refs) > 0 {
		text += "\n\nAttached files:\n" + strings.Join(refs, "\n")
	}
	return append(blocks, map[string]any{"type": "text", "text": text}), nil
}
