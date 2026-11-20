package claude

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

// claudeRequest is an unanswered can_use_tool request.
type claudeRequest struct {
	id       string
	input    json.RawMessage
	question bool
	suggest  json.RawMessage   // permission_suggestions, applied when the user allows for the session
	texts    map[string]string // Question.ID to question text, for AskUserQuestion answers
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

// onControlRequest turns can_use_tool into request.created. Other requests from the CLI, such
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
		if replyErr := c.reply(id, map[string]any{"subtype": "error", "request_id": id, "error": "unsupported request"}, nil); replyErr != nil {
			c.logger.Warn("reject claude control request", "subtype", r.Subtype, "error", replyErr)
		}
		return
	}
	req := &claudeRequest{id: id, input: r.Input, suggest: r.Suggest}
	out := &agent.Request{ID: id, Kind: agent.RequestApproval, ItemKey: toolKey(r.ToolUseID)}
	if r.ToolName == "AskUserQuestion" {
		req.question, out.Kind = true, agent.RequestQuestion
		out.Questions, req.texts = claudeQuestions(r.Input)
	} else {
		out.Approval = &agent.Approval{Tool: r.ToolName, Reason: r.Reason, Input: r.Input}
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
	c.requests[id] = req
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventRequestCreated, Request: out})
}

func claudeQuestions(input json.RawMessage) ([]agent.Question, map[string]string) {
	var in struct {
		Questions []claudeQuestion `json:"questions"`
	}
	if json.Unmarshal(input, &in) != nil {
		in.Questions = nil // an unexpected shape yields a request with no questions
	}
	questions := make([]agent.Question, 0, len(in.Questions))
	texts := make(map[string]string, len(in.Questions))
	for i, q := range in.Questions {
		id := fmt.Sprintf("q%d", i+1)
		texts[id] = q.Question
		out := agent.Question{ID: id, Header: q.Header, Text: q.Question, MultiSelect: q.MultiSelect, AllowOther: true}
		for _, o := range q.Options {
			out.Options = append(out.Options, agent.Option{Label: o.Label, Description: o.Description})
		}
		questions = append(questions, out)
	}
	return questions, texts
}

// Respond implements adapter.Conn. Answers to AskUserQuestion go back in updatedInput.answers, keyed by
// question text; multiple selections are joined with ", " as Claude Code's own UI does.
func (c *claudeConn) Respond(_ context.Context, requestID string, r agent.Response) error {
	c.mu.Lock()
	req, ok := c.requests[requestID]
	delete(c.requests, requestID)
	c.mu.Unlock()
	if !ok {
		return fmt.Errorf("%w: request %q is not open", agent.ErrInvalid, requestID)
	}
	decision := map[string]any{"behavior": "deny", "message": denyMessage(r.Message)}
	if r.Allow {
		decision = allowDecision(req, &r)
	}
	return c.reply(requestID, map[string]any{"subtype": "success", "request_id": requestID, "response": decision}, req)
}

// allowDecision builds the can_use_tool allow response; question answers are keyed by the
// question text, as AskUserQuestion expects.
func allowDecision(req *claudeRequest, r *agent.Response) map[string]any {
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
	if r.Scope == agent.ScopeSession && !req.question && len(req.suggest) > 0 {
		decision["updatedPermissions"] = req.suggest
	}
	return decision
}

func (c *claudeConn) reply(id string, response map[string]any, req *claudeRequest) error {
	if err := c.child.Write(map[string]any{"type": "control_response", "response": response}); err != nil {
		if req != nil {
			c.mu.Lock()
			c.requests[id] = req // still open; the caller may retry
			c.mu.Unlock()
		}
		return &agent.FailureError{Reason: agent.FailureTransport, Err: err}
	}
	return nil
}

func denyMessage(m string) string {
	if m == "" {
		return "The user denied this action."
	}
	return m
}

func (c *claudeConn) withdraw(id string) {
	c.mu.Lock()
	_, ok := c.requests[id]
	delete(c.requests, id)
	c.mu.Unlock()
	if ok {
		c.emit(&agent.Event{Type: agent.EventRequestWithdrawn, Request: &agent.Request{ID: id}})
	}
}

func toolKey(toolUseID string) string {
	if toolUseID == "" {
		return ""
	}
	return "tool:" + toolUseID
}

func claudeToolItem(b *claudeBlock) *agent.Item {
	item := &agent.Item{Key: toolKey(b.ID), Status: agent.ItemInProgress}
	var in struct {
		Command  string `json:"command"`
		FilePath string `json:"file_path"`
	}
	if json.Unmarshal(b.Input, &in) != nil {
		in.Command, in.FilePath = "", "" // only well-known tools carry these fields
	}
	switch b.Name {
	case "Bash":
		item.Kind, item.Command = agent.ItemCommand, &agent.Command{Command: in.Command}
	case "Edit", "MultiEdit", "Write", "NotebookEdit":
		kind := "update"
		if b.Name == "Write" {
			kind = "add"
		}
		item.Kind = agent.ItemFileChange
		item.FileChange = &agent.FileChange{Files: []agent.FileEdit{{Path: in.FilePath, Kind: kind}}}
		item.Tool = &agent.ToolCall{Name: b.Name, Input: b.Input}
	default:
		server, name := "", b.Name
		if rest, ok := strings.CutPrefix(b.Name, "mcp__"); ok {
			server, name, _ = strings.Cut(rest, "__")
		}
		item.Kind, item.Tool = agent.ItemToolCall, &agent.ToolCall{Server: server, Name: name, Input: b.Input}
	}
	return item
}

func completeClaudeTool(item *agent.Item, output string, failed bool) {
	item.Status = agent.ItemCompleted
	if failed {
		item.Status = agent.ItemFailed
	}
	switch {
	case item.Command != nil:
		item.Command.Output = output
	case item.Tool != nil:
		if data, err := json.Marshal(output); err == nil {
			item.Tool.Output = data
		} else {
			item.Tool.Error = "encode tool output: " + err.Error()
		}
		if failed {
			item.Tool.Error = output
		}
	default:
	}
}

// claudeResultText flattens a tool_result's content, which is a string or a list of blocks.
func claudeResultText(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	var blocks []claudeBlock
	if json.Unmarshal(raw, &blocks) != nil {
		return ""
	}
	parts := make([]string, 0, len(blocks))
	for i := range blocks {
		if blocks[i].Text != "" {
			parts = append(parts, blocks[i].Text)
		}
	}
	return strings.Join(parts, "\n")
}

// claudeContent builds the user message content: plain text, or blocks when images are attached.
// Other attachments are referenced by path so the agent can read them with its own tools.
func claudeContent(in agent.Input) (any, error) {
	if len(in.Attachments) == 0 {
		return in.Text, nil
	}
	blocks := []map[string]any{}
	var refs []string
	for _, a := range in.Attachments {
		if !strings.HasPrefix(a.MediaType, "image/") {
			refs = append(refs, a.Path)
			continue
		}
		data, err := os.ReadFile(a.Path)
		if err != nil {
			return nil, fmt.Errorf("%w: read attachment: %w", agent.ErrInvalid, err)
		}
		blocks = append(blocks, map[string]any{"type": "image", "source": map[string]any{
			"type": "base64", "media_type": a.MediaType, "data": base64.StdEncoding.EncodeToString(data),
		}})
	}
	text := in.Text
	if len(refs) > 0 {
		text += "\n\nAttached files:\n" + strings.Join(refs, "\n")
	}
	return append(blocks, map[string]any{"type": "text", "text": text}), nil
}
