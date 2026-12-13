package fsstore

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
)

// GitRemoteResolver reads Git remotes directly from .git/config without spawning subprocesses,
// supporting both standard repositories and linked Git worktrees (§5.1.1).
type GitRemoteResolver struct{}

var _ bizstore.RemoteResolver = GitRemoteResolver{}

// Remotes discovers configured remotes for the Git repository containing cwd.
func (GitRemoteResolver) Remotes(_ context.Context, cwd string) ([]bizstore.Remote, error) {
	if strings.TrimSpace(cwd) == "" {
		return nil, nil
	}
	commonDir, ok := findGitCommonDir(cwd)
	if !ok {
		return nil, nil
	}
	return parseGitConfigRemotes(commonDir)
}

func findGitCommonDir(start string) (string, bool) {
	dir, err := filepath.Abs(start)
	if err != nil {
		return "", false
	}
	for {
		if common, ok := resolveDotGit(dir); ok {
			return common, true
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", false
		}
		dir = parent
	}
}

func resolveDotGit(dir string) (string, bool) {
	dotGit := filepath.Join(dir, ".git")
	info, err := os.Stat(dotGit)
	if err != nil {
		return "", false
	}
	if info.IsDir() {
		return dotGit, true
	}
	gitDir, ok := readGitDirFile(dir)
	if !ok {
		return "", false
	}
	return resolveWorktreeCommonDir(gitDir), true
}

func readGitDirFile(dir string) (string, bool) {
	data, err := readRootFile(dir, ".git")
	if err != nil {
		return "", false
	}
	gitDir, ok := strings.CutPrefix(strings.TrimSpace(string(data)), "gitdir:")
	if !ok {
		return "", false
	}
	gitDir = strings.TrimSpace(gitDir)
	if gitDir == "" {
		return "", false
	}
	if !filepath.IsAbs(gitDir) {
		gitDir = filepath.Join(dir, gitDir)
	}
	return filepath.Clean(gitDir), true
}

func resolveWorktreeCommonDir(gitDir string) string {
	commonRaw, err := readRootFile(gitDir, "commondir")
	if err != nil {
		return gitDir
	}
	common := strings.TrimSpace(string(commonRaw))
	if common == "" {
		return gitDir
	}
	if !filepath.IsAbs(common) {
		common = filepath.Join(gitDir, common)
	}
	return filepath.Clean(common)
}

func parseGitConfigRemotes(commonDir string) (remotes []bizstore.Remote, retErr error) {
	root, err := os.OpenRoot(commonDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("open git common dir: %w", err)
	}
	defer func() {
		if cerr := root.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close git common dir: %w", cerr)
		}
	}()

	f, err := root.Open("config")
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("open git config: %w", err)
	}
	defer func() {
		if cerr := f.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close git config: %w", cerr)
		}
	}()

	return scanGitConfigRemotes(f)
}

func scanGitConfigRemotes(r io.Reader) ([]bizstore.Remote, error) {
	var remotes []bizstore.Remote
	var currentRemote string
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") || strings.HasPrefix(line, ";") {
			continue
		}
		if strings.HasPrefix(line, "[") && strings.HasSuffix(line, "]") {
			currentRemote = parseRemoteSectionHeader(line[1 : len(line)-1])
			continue
		}
		if currentRemote == "" {
			continue
		}
		key, val, ok := strings.Cut(line, "=")
		if !ok || !strings.EqualFold(strings.TrimSpace(key), "url") {
			continue
		}
		if urlVal := strings.TrimSpace(val); urlVal != "" {
			remotes = append(remotes, bizstore.Remote{Name: currentRemote, URL: urlVal})
			currentRemote = "" // take first url per remote section
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("scan git config: %w", err)
	}
	return remotes, nil
}

func parseRemoteSectionHeader(header string) string {
	header = strings.TrimSpace(header)
	rest, ok := strings.CutPrefix(header, "remote")
	if !ok {
		return ""
	}
	rest = strings.TrimSpace(rest)
	if len(rest) >= 2 && rest[0] == '"' && rest[len(rest)-1] == '"' {
		return rest[1 : len(rest)-1]
	}
	return ""
}
