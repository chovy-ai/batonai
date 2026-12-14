package turn

import (
	"context"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Tooling is how daemon-owned tool servers reach this daemon. Endpoint is the full HTTPS URL and
// Sign signs a token subject with the daemon credential.
type Tooling struct {
	Executable string
	Endpoint   string
	CertSHA256 string
	Sign       func(subject string) string
}

// Request is everything prepareTurn reads. Archived reports whether the root session is
// archived; Context is the dispatched submission's provider-only context.
type Request struct {
	Input    contract.TurnInput
	Archived bool
	Context  string
	Tools    Tooling
}

// Prepared is the merged result of every turn source. With Hold the submission stays queued
// and nothing else is set. Settings is the session's settings after the item's patch, Reset is
// that patch and Event the conversation.updated payload (nil when nothing changed). AfterCommit
// lists the sources' commit callbacks in slot order.
type Prepared struct {
	Hold        bool
	Context     string
	Launch      contract.Launch
	Settings    contract.Settings
	Reset       contract.SettingsPatch
	Event       *session.SettingsEvent
	AfterCommit []func()
}

// Prepare runs the registered sources in slot order and merges their parts. An archived root
// holds without running any source, and Hold is ignored for TriggerResume. Instructions are
// joined by a blank line, lists are appended, a later Env value wins, and Context is the
// sources' context followed by the submission's. Every LaunchTool becomes an MCP server of the
// daemon executable with one token per session, and its tools are auto-approved. Native
// subagents are always disabled. A source error, an invalid item patch (202009) or a tool
// without Tooling fails the preparation.
func Prepare(ctx context.Context, req *Request, sources map[contract.TurnSlot]contract.TurnSource) (Prepared, error) {
	resume := req.Input.Trigger == contract.TriggerResume
	if req.Archived && !resume {
		return Prepared{Hold: true}, nil
	}
	patch, err := queue.InputPatch(&req.Input.Input)
	if err != nil {
		return Prepared{}, fmt.Errorf("prepare turn settings: %w", err)
	}
	next, event, err := session.SettingsUpdate(req.Input.Session.Settings, patch)
	if err != nil {
		return Prepared{}, fmt.Errorf("prepare turn settings: %w", err)
	}
	out := Prepared{Settings: next, Reset: patch, Event: event, Launch: contract.Launch{DisableNativeSubagents: true}}
	contexts := []string{}
	tools := []contract.LaunchTool{}
	for _, slot := range contract.TurnSlots() {
		source := sources[slot]
		if source == nil {
			continue
		}
		part, err := source(ctx, req.Input)
		if err != nil {
			return Prepared{}, fmt.Errorf("prepare turn source %d: %w", slot, err)
		}
		if part.Hold && !resume {
			return Prepared{Hold: true}, nil
		}
		if part.AfterCommit != nil {
			out.AfterCommit = append(out.AfterCommit, part.AfterCommit)
		}
		contexts = appendText(contexts, part.Context)
		mergeLaunch(&out.Launch, &part.Launch)
		tools = append(tools, part.Launch.Tools...)
	}
	out.Context = strings.Join(appendText(contexts, req.Context), "\n\n")
	if err := addTools(&out.Launch, tools, req.Input.Session.ID, &req.Tools); err != nil {
		return Prepared{}, err
	}
	return out, nil
}

func appendText(texts []string, text string) []string {
	if text = strings.TrimSpace(text); text != "" {
		return append(texts, text)
	}
	return texts
}

func mergeLaunch(out *contract.Launch, part *contract.LaunchPart) {
	if text := strings.TrimSpace(part.Instructions); text != "" {
		if out.Instructions != "" {
			out.Instructions += "\n\n"
		}
		out.Instructions += text
	}
	out.Skills = append(out.Skills, part.Skills...)
	out.DisabledRuntimeSkills = append(out.DisabledRuntimeSkills, part.DisabledRuntimeSkills...)
	out.MCPServers = append(out.MCPServers, part.MCPServers...)
	out.Args = append(out.Args, part.Args...)
	for key, value := range part.Env {
		if out.Env == nil {
			out.Env = map[string]string{}
		}
		out.Env[key] = value
	}
}

func addTools(out *contract.Launch, tools []contract.LaunchTool, sessionID string, tooling *Tooling) error {
	if len(tools) == 0 {
		return nil
	}
	if tooling.Executable == "" || tooling.Endpoint == "" || tooling.Sign == nil {
		return fmt.Errorf("launch daemon tool %q without daemon tooling: %w", tools[0].Name, errs.ErrInternal)
	}
	token := tooling.Sign(contract.TokenSubject(sessionID))
	for i := range tools {
		tool := &tools[i]
		out.MCPServers = append(out.MCPServers, contract.MCPServer{
			Name: tool.Name, Command: tooling.Executable, Args: append([]string(nil), tool.Args...),
			Env: map[string]string{
				contract.ToolEnvEndpoint: tooling.Endpoint,
				contract.ToolEnvCert:     tooling.CertSHA256,
				contract.ToolEnvSession:  sessionID,
				contract.ToolEnvToken:    token,
			},
		})
		out.AllowedTools = append(out.AllowedTools, tool.Tools...)
	}
	return nil
}
