package claude

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	claudeMetadataBytes   = 256 * 1024
	maxClaudeHistoryBytes = 64 * 1024 * 1024
)

var (
	claudeUUID               = regexp.MustCompile(`(?i)^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
	errClaudeMetadataMissing = errors.New("no readable Claude history metadata")
)

type claudeLogEntry struct {
	Type      string          `json:"type"`
	SessionID string          `json:"sessionId"`
	Cwd       string          `json:"cwd"`
	Timestamp time.Time       `json:"timestamp"`
	Message   json.RawMessage `json:"message"`
	Meta      bool            `json:"isMeta"`
	Summary   bool            `json:"isCompactSummary"`
}

func listClaudeLogs(ctx context.Context, root *os.Root) ([]*claudeHistoryLog, error) {
	var output []*claudeHistoryLog
	err := forClaudeLog(ctx, root, func(path, id string) (bool, error) {
		row, err := readClaudeMetadata(root, path, id)
		if errors.Is(err, errClaudeMetadataMissing) {
			return false, nil
		}
		if err != nil {
			return false, err
		}
		output = append(output, row)
		return false, nil
	})
	return output, err
}

func findClaudeLog(ctx context.Context, root *os.Root, id string) (*claudeHistoryLog, error) {
	var result *claudeHistoryLog
	err := forClaudeLog(ctx, root, func(path, candidate string) (bool, error) {
		if candidate != id {
			return false, nil
		}
		var err error
		result, err = readClaudeMetadata(root, path, candidate)
		if errors.Is(err, errClaudeMetadataMissing) {
			return false, nil
		}
		return result != nil, err
	})
	if err != nil {
		return nil, err
	}
	if result == nil {
		return nil, fmt.Errorf("find Claude history: %w", errs.ErrInvalidArgument)
	}
	return result, nil
}

func forClaudeLog(ctx context.Context, root *os.Root, visit func(path, id string) (bool, error)) error {
	dirs, err := fs.ReadDir(root.FS(), ".")
	if err != nil {
		return fmt.Errorf("list Claude history projects: %w", err)
	}
	for _, dir := range dirs {
		if dir.IsDir() {
			stop, err := visitClaudeProject(ctx, root, dir.Name(), visit)
			if stop || err != nil {
				return err
			}
		}
	}
	return nil
}

func visitClaudeProject(ctx context.Context, root *os.Root, dir string, visit func(path, id string) (bool, error)) (bool, error) {
	entries, err := fs.ReadDir(root.FS(), dir)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("read Claude history project: %w", err)
	}
	for _, entry := range entries {
		if err := ctx.Err(); err != nil {
			return false, fmt.Errorf("cancel Claude history scan: %w", err)
		}
		id, valid := strings.CutSuffix(entry.Name(), ".jsonl")
		if !valid || !claudeUUID.MatchString(id) || !entry.Type().IsRegular() {
			continue
		}
		if stop, err := visit(filepath.Join(dir, entry.Name()), id); stop || err != nil {
			return stop, err
		}
	}
	return false, nil
}

func readClaudeMetadata(root *os.Root, path, id string) (*claudeHistoryLog, error) {
	data, info, err := readClaudeLogBytes(root, path, claudeMetadataBytes)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, errClaudeMetadataMissing
	}
	if err != nil {
		return nil, err
	}
	for raw := range bytes.SplitSeq(data, []byte{'\n'}) {
		var entry claudeLogEntry
		if json.Unmarshal(raw, &entry) != nil || entry.Type != "user" || entry.Meta || entry.Summary ||
			!filepath.IsAbs(entry.Cwd) || (entry.SessionID != "" && entry.SessionID != id) {
			continue
		}
		text := claudeHistoryPrompt(entry.Message)
		if text == "" {
			continue
		}
		created := entry.Timestamp
		if created.IsZero() {
			created = info.ModTime()
		}
		return &claudeHistoryLog{relative: path, source: agentrun.NativeCandidate{
			ID: id, Provider: agentrun.ProviderClaude, Title: adapter.Truncate(text, 200), Cwd: filepath.Clean(entry.Cwd),
			CreatedAt: created.UTC(), UpdatedAt: info.ModTime().UTC(),
		}}, nil
	}
	return nil, errClaudeMetadataMissing
}

func readClaudeLogBytes(root *os.Root, path string, limit int64) (data []byte, info fs.FileInfo, err error) {
	file, err := root.Open(path)
	if err != nil {
		return nil, nil, fmt.Errorf("open Claude history log: %w", err)
	}
	defer func() {
		if closeErr := file.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close Claude history input: %w", closeErr))
		}
	}()
	info, err = file.Stat()
	if err != nil {
		return nil, nil, fmt.Errorf("stat Claude history log: %w", err)
	}
	if !info.Mode().IsRegular() {
		return nil, info, errs.ErrInvalidArgument
	}
	data, err = io.ReadAll(io.LimitReader(file, limit))
	if err != nil {
		return nil, info, fmt.Errorf("read Claude history log: %w", err)
	}
	return data, info, nil
}

func loadClaudeLog(ctx context.Context, root *os.Root, path string) ([]byte, error) {
	if err := ctx.Err(); err != nil {
		return nil, fmt.Errorf("cancel Claude history load: %w", err)
	}
	data, _, err := readClaudeLogBytes(root, path, maxClaudeHistoryBytes+1)
	if err == nil && len(data) > maxClaudeHistoryBytes {
		return nil, fmt.Errorf("import Claude history exceeds the size limit: %w", errs.ErrInvalidArgument)
	}
	return data, err
}

func writeClaudeBranch(root *os.Root, path string, data []byte) (err error) {
	file, err := root.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return fmt.Errorf("create Claude history branch: %w", err)
	}
	defer func() {
		if closeErr := file.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close Claude history branch: %w", closeErr))
		}
		if err != nil {
			if removeErr := root.Remove(path); removeErr != nil {
				err = errors.Join(err, fmt.Errorf("clean incomplete Claude history branch: %w", removeErr))
			}
		}
	}()
	if _, err := file.Write(data); err != nil {
		return fmt.Errorf("write Claude history branch: %w", err)
	}
	return nil
}
