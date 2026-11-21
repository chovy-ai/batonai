package adapter

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/proc"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

const (
	loginShellTimeout = 3 * time.Second // then KillGrace before SIGKILL (§9.3.16)
	versionTimeout    = 10 * time.Second
)

// Executable finds one provider's CLI (§9.3.16): the daemon.json path, then the daemon's PATH,
// then the user's login shell; it then checks the version.
type Executable struct {
	Procs      process.Manager
	Clock      clock.Clock
	Name       string // command name, e.g. claude
	Configured string // daemon.json agents.<kind>.path
	Minimum    string // lowest supported version
}

// Probe returns an unavailable Runtime with a reason when the CLI is missing or too old; the
// error is reserved for failures to run the checks themselves.
func (e *Executable) Probe(ctx context.Context) (agentrun.Runtime, error) {
	path := e.Find(ctx)
	if path == "" {
		return agentrun.Runtime{Reason: agentrun.RuntimeNotInstalled}, nil
	}
	out, err := RunOnce(ctx, e.Procs, e.Clock, &process.Spec{Path: path, Args: []string{"--version"}, Stdio: true}, versionTimeout)
	if err != nil {
		return agentrun.Runtime{}, fmt.Errorf("check %s version: %w", e.Name, err)
	}
	if out.Status.Code != 0 {
		return agentrun.Runtime{}, fmt.Errorf("check %s version: exit code %d: %s", e.Name, out.Status.Code, out.Stderr)
	}
	version := parseVersion(out.Stdout)
	rt := agentrun.Runtime{Available: true, Path: path, Version: version}
	if version == "" || compareVersions(version, e.Minimum) < 0 {
		rt.Available, rt.Reason = false, agentrun.RuntimeUnsupportedVersion
	}
	return rt, nil
}

// Find returns the absolute, symlink-resolved path, or "" when the CLI is not found.
func (e *Executable) Find(ctx context.Context) string {
	if e.Configured != "" {
		path, err := proc.LookPath(e.Configured)
		if err != nil {
			return ""
		}
		return resolveLink(path)
	}
	if path, err := proc.LookPath(e.Name); err == nil {
		return resolveLink(path)
	}
	return e.fromLoginShell(ctx)
}

// fromLoginShell asks `$SHELL -ilc` for the command's path, resolving symlinked directories
// before the shell exits because fnm's per-shell directories vanish with it.
func (e *Executable) fromLoginShell(ctx context.Context) string {
	shell := os.Getenv("SHELL")
	switch filepath.Base(shell) {
	case "bash", "zsh", "sh", "dash", "ksh":
	default:
		return ""
	}
	if !filepath.IsAbs(shell) || !safeCommandName(e.Name) {
		return ""
	}
	script := "unalias " + e.Name + " 2>/dev/null; unset -f " + e.Name + " 2>/dev/null\n" +
		"p=$(command -v " + e.Name + " 2>/dev/null) || exit 0\n" +
		`case "$p" in /*) ;; *) exit 0 ;; esac` + "\n" +
		`d=$(cd "$(dirname "$p")" 2>/dev/null && pwd -P) || exit 0` + "\n" +
		`printf '%s\n' "$d/$(basename "$p")"` + "\n"
	out, err := RunOnce(ctx, e.Procs, e.Clock, &process.Spec{Path: shell, Args: []string{"-ilc", script}, Stdio: true}, loginShellTimeout)
	if err != nil || out.Status.Code != 0 {
		return ""
	}
	lines := strings.Split(strings.TrimSpace(out.Stdout), "\n")
	path := strings.TrimSpace(lines[len(lines)-1]) // rc files may print banners first
	if !filepath.IsAbs(path) {
		return ""
	}
	if _, err := proc.LookPath(path); err != nil {
		return ""
	}
	return resolveLink(path)
}

// resolveLink resolves symlinked directories but keeps the command's own name: an npm-installed
// CLI is a symlink to a script whose interpreter lives next to the link, not next to the script.
func resolveLink(path string) string {
	if dir, err := filepath.EvalSymlinks(filepath.Dir(path)); err == nil {
		return filepath.Join(dir, filepath.Base(path))
	}
	return path
}

func safeCommandName(name string) bool {
	if name == "" {
		return false
	}
	for _, r := range name {
		ok := r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' || r == '_' || r == '.'
		if !ok {
			return false
		}
	}
	return true
}

// parseVersion returns the first dotted number in `--version` output such as
// "2.1.319 (Claude Code)" or "codex-cli 0.170.0", or "" when there is none.
func parseVersion(out string) string {
	for field := range strings.FieldsSeq(out) {
		field = strings.TrimPrefix(field, "v")
		end := 0
		for end < len(field) && (field[end] == '.' || field[end] >= '0' && field[end] <= '9') {
			end++
		}
		if v := strings.Trim(field[:end], "."); strings.Contains(v, ".") {
			return v
		}
	}
	return ""
}

// compareVersions compares dotted numeric versions; missing parts count as zero.
func compareVersions(a, b string) int {
	as, bs := strings.Split(a, "."), strings.Split(b, ".")
	for i := range max(len(as), len(bs)) {
		x, y := versionPart(as, i), versionPart(bs, i)
		if x != y {
			if x < y {
				return -1
			}
			return 1
		}
	}
	return 0
}

func versionPart(parts []string, i int) int {
	if i >= len(parts) {
		return 0
	}
	n, err := strconv.Atoi(parts[i])
	if err != nil {
		return 0
	}
	return n
}
