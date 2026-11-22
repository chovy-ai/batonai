package codex

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	nativePageSize = 50
	maxNativeTurns = 10_000
)

var _ adapter.History = (*Adapter)(nil)

type nativeThread struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Preview   string `json:"preview"`
	Cwd       string `json:"cwd"`
	CreatedAt int64  `json:"createdAt"`
	UpdatedAt int64  `json:"updatedAt"`
	Ephemeral bool   `json:"ephemeral"`
}

type historyCursor struct {
	Archived bool   `json:"archived"`
	Cursor   string `json:"cursor,omitempty"`
}

// ListHistory reads active threads first and then archived history.
func (a *Adapter) ListHistory(ctx context.Context, cursor string) (agentrun.NativeHistoryPage, error) {
	position, err := decodeHistoryCursor(cursor)
	if err != nil {
		return agentrun.NativeHistoryPage{}, err
	}
	_, server, err := a.getServer(ctx)
	if err != nil {
		return agentrun.NativeHistoryPage{}, err
	}
	params := map[string]any{
		"limit": nativePageSize, "archived": position.Archived, "sortKey": "updated_at",
		"useStateDbOnly": true, "sourceKinds": []string{"cli", "vscode", "appServer", "exec"},
	}
	if position.Cursor != "" {
		params["cursor"] = position.Cursor
	}
	var page struct {
		Data       []nativeThread `json:"data"`
		NextCursor string         `json:"nextCursor"`
	}
	if err := historyCall(ctx, server, "thread/list", params, &page); err != nil {
		return agentrun.NativeHistoryPage{}, err
	}
	result := agentrun.NativeHistoryPage{Sessions: make([]agentrun.NativeCandidate, 0, len(page.Data))}
	for i := range page.Data {
		if candidate, valid := page.Data[i].candidate(); valid {
			result.Sessions = append(result.Sessions, candidate)
		}
	}
	next, err := nextHistoryCursor(position, page.NextCursor)
	if err != nil {
		return result, err
	}
	result.NextCursor = next
	return result, nil
}

// ForkHistory reads the transcript of a new provider thread while the source remains untouched.
func (a *Adapter) ForkHistory(ctx context.Context, id string) (agentrun.NativeHistory, error) {
	_, server, err := a.getServer(ctx)
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	var info struct {
		Thread nativeThread `json:"thread"`
	}
	if err := historyCall(ctx, server, "thread/read", map[string]any{"threadId": id}, &info); err != nil {
		return agentrun.NativeHistory{}, err
	}
	source, valid := info.Thread.candidate()
	if !valid || source.ID != id {
		return agentrun.NativeHistory{}, fmt.Errorf("invalid native history metadata: %w", errs.ErrInvalidArgument)
	}
	if err := historyCall(ctx, server, "thread/fork", map[string]any{"threadId": id, "excludeTurns": true}, &info); err != nil {
		return agentrun.NativeHistory{}, err
	}
	branch := info.Thread.ID
	if branch == "" || branch == id {
		return agentrun.NativeHistory{}, fmt.Errorf("provider did not create an independent history: %w", agentrun.ErrForkFailed)
	}
	turns, err := readNativeTurns(ctx, server, branch, source.CreatedAt)
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	return agentrun.NativeHistory{Source: source, Reference: (codexRef{Thread: branch}).encode(), Turns: turns}, nil
}

func (t *nativeThread) candidate() (agentrun.NativeCandidate, bool) {
	if t.ID == "" || !filepath.IsAbs(t.Cwd) || t.Ephemeral || t.CreatedAt <= 0 {
		return agentrun.NativeCandidate{}, false
	}
	title := strings.TrimSpace(t.Name)
	if title == "" {
		title = strings.TrimSpace(t.Preview)
	}
	if title == "" {
		title = "Codex"
	}
	times := max(t.CreatedAt, t.UpdatedAt)
	return agentrun.NativeCandidate{
		ID: t.ID, Provider: agentrun.ProviderCodex, Title: title, Cwd: filepath.Clean(t.Cwd),
		CreatedAt: time.Unix(t.CreatedAt, 0).UTC(), UpdatedAt: time.Unix(times, 0).UTC(),
	}, true
}

func decodeHistoryCursor(cursor string) (historyCursor, error) {
	var position historyCursor
	if cursor != "" {
		data, err := base64.RawURLEncoding.DecodeString(cursor)
		if err != nil || json.Unmarshal(data, &position) != nil {
			return position, fmt.Errorf("invalid native history cursor: %w", errs.ErrInvalidArgument)
		}
	}
	return position, nil
}

func nextHistoryCursor(current historyCursor, cursor string) (string, error) {
	if cursor == "" && current.Archived {
		return "", nil
	}
	position := historyCursor{Archived: current.Archived || cursor == "", Cursor: cursor}
	data, err := json.Marshal(position)
	if err != nil {
		return "", fmt.Errorf("encode native history cursor: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(data), nil
}

func historyCall(ctx context.Context, s *codexServer, method string, params map[string]any, out any) error {
	raw, err := s.call(ctx, method, params)
	if err != nil {
		return fmt.Errorf("read codex native %s: %w", method, err)
	}
	if err := json.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("decode codex native %s: %w", method, err)
	}
	return nil
}
