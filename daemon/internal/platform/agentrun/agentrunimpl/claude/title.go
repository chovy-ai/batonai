package claude

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

// GenerateTitle uses print mode without saving a provider conversation.
func (a *Adapter) GenerateTitle(ctx context.Context, model, query string) (_ string, err error) {
	path, err := a.executable(ctx)
	if err != nil {
		return "", err
	}
	dir, err := os.MkdirTemp("", "baton-claude-title-")
	if err != nil {
		return "", fmt.Errorf("create title workspace: %w", err)
	}
	defer func() {
		if cleanupErr := os.RemoveAll(dir); cleanupErr != nil {
			err = errors.Join(err, fmt.Errorf("remove title workspace: %w", cleanupErr))
		}
	}()
	args := []string{
		"--print", "--output-format", "text", "--no-session-persistence", "--tools", "",
		"--strict-mcp-config", "--mcp-config", `{"mcpServers":{}}`, "--disable-slash-commands",
		"--setting-sources", "", "--settings", `{"enabledPlugins":{},"syncClaudeAiPlugins":false,"autoMemoryEnabled":false}`,
		"--append-system-prompt", adapter.TitleInstructions,
	}
	if model != "" {
		args = append(args, "--model", model)
	}
	spec := &process.Spec{Path: path, Args: args, Dir: dir, Env: claudeEnv(path)}
	title, err := adapter.RunTitle(ctx, a.procs, a.clock, spec, query, "")
	if err != nil {
		return "", fmt.Errorf("generate claude title: %w", err)
	}
	return title, nil
}
