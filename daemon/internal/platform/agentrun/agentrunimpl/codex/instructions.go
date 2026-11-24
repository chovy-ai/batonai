package codex

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

func openInheritedThread(ctx context.Context, s *codexServer, spec *adapter.OpenSpec, source codexRef, params map[string]any) (codexRef, error) {
	method, reason := "thread/resume", agentrun.FailureResumeRejected
	var boundedFork bool
	if spec.Fork != nil {
		method, reason = "thread/fork", agentrun.FailureForkFailed
		// An earlier turn may predate the latest instructions in the source ref.
		boundedFork = spec.Fork.TurnRef != ""
	}
	codexApplySettings(params, &spec.Spec)
	if err := applyThreadLaunch(params, spec); err != nil {
		return codexRef{}, err
	}
	hash, inject := codexInstructionUpdate(params, spec.Instructions, source.InstructionsHash, boundedFork)
	raw, err := s.call(ctx, method, params)
	if err != nil {
		return codexRef{}, &agentrun.FailureError{Reason: reason, Err: fmt.Errorf("open codex thread with %s: %w", method, err)}
	}
	var resp struct {
		Thread codexThreadInfo `json:"thread"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		return codexRef{}, fmt.Errorf("parse codex %s: %w", method, err)
	}
	if inject {
		if err := injectCodexInstructions(ctx, s, resp.Thread.ID, spec.Instructions); err != nil {
			return codexRef{}, err
		}
	}
	return codexRef{Thread: resp.Thread.ID, InstructionsHash: hash}, nil
}

// codexInstructionUpdate keeps ordinary threads without agent instructions on the provider's
// defaults. A missing hash is unknown for threads with configured instructions.
func codexInstructionUpdate(params map[string]any, instructions, previous string, boundedFork bool) (hash string, inject bool) {
	if _, configured := params["developerInstructions"]; !configured && previous == "" {
		return "", false
	}
	params["developerInstructions"] = instructions
	hash = codexInstructionsHash(instructions)
	return hash, boundedFork || hash != previous
}

func codexInstructionsHash(instructions string) string {
	return fmt.Sprintf("%x", sha256.Sum256([]byte(instructions)))
}

func injectCodexInstructions(ctx context.Context, s *codexServer, thread, instructions string) error {
	// Resume and fork update the thread config without replacing the developer message in history.
	text := "The agent instructions have changed. Earlier agent instructions no longer apply."
	if instructions != "" {
		text += " Follow these new agent instructions instead:\n\n" + instructions
	}
	_, err := s.call(ctx, "thread/inject_items", map[string]any{
		"threadId": thread,
		"items": []any{map[string]any{
			"type": "message", "role": "developer",
			"content": []any{map[string]string{"type": "input_text", "text": text}},
		}},
	})
	if err != nil {
		return fmt.Errorf("update codex thread instructions: %w", err)
	}
	return nil
}
