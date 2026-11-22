package codex

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

// GenerateTitle uses a temporary configuration with no user tools, MCP or skills.
func (a *Adapter) GenerateTitle(ctx context.Context, model, query string) (_ string, err error) {
	path, err := a.executable(ctx)
	if err != nil {
		return "", err
	}
	dir, err := os.MkdirTemp("", "baton-codex-title-")
	if err != nil {
		return "", fmt.Errorf("create title workspace: %w", err)
	}
	defer func() {
		if cleanupErr := os.RemoveAll(dir); cleanupErr != nil {
			err = errors.Join(err, fmt.Errorf("remove title workspace: %w", cleanupErr))
		}
	}()
	home := filepath.Join(dir, "config")
	project := filepath.Join(dir, "workspace")
	if err := os.Mkdir(project, 0o700); err != nil {
		return "", fmt.Errorf("create isolated title directory: %w", err)
	}
	if err := a.prepareTitleConfig(home); err != nil {
		return "", err
	}
	instructions, err := json.Marshal(adapter.TitleInstructions)
	if err != nil {
		return "", fmt.Errorf("encode title instructions: %w", err)
	}
	output := filepath.Join(dir, "title.txt")
	args := []string{
		"exec", "--json", "--skip-git-repo-check", "--ephemeral", "--sandbox", "read-only",
		"--disable", "shell_tool", "--disable", "unified_exec", "--disable", "plugins", "--disable", "apps",
		"--config", `web_search="disabled"`, "--config", "developer_instructions=" + string(instructions), "--output-last-message", output,
	}
	if model != "" {
		args = append(args, "--model", model)
	}
	spec := &process.Spec{
		Path: path, Dir: project, Args: append(args, "-"),
		Env: adapter.MergeEnv(pathFirstEnv(path), map[string]string{"CODEX_HOME": home}),
	}
	title, err := adapter.RunTitle(ctx, a.procs, a.clock, spec, query, output)
	if err != nil {
		return "", fmt.Errorf("generate codex title: %w", err)
	}
	return title, nil
}

func (a *Adapter) prepareTitleConfig(home string) (err error) {
	if err := os.Mkdir(home, 0o700); err != nil {
		return fmt.Errorf("create isolated codex config: %w", err)
	}
	root, err := os.OpenRoot(home)
	if err != nil {
		return fmt.Errorf("open isolated codex config: %w", err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close isolated codex config: %w", closeErr))
		}
	}()
	local, err := adapter.LocalDir(a.localHome, ".codex")
	if err != nil {
		return fmt.Errorf("locate codex login configuration: %w", err)
	}
	if _, err := writeConfig(root, local, nil, nil); err != nil {
		return err
	}
	return linkAuth(root, local)
}
