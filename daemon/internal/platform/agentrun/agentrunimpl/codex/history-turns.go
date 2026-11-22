package codex

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

type nativeTurn struct {
	ID        string            `json:"id"`
	Status    string            `json:"status"`
	StartedAt int64             `json:"startedAt"`
	ItemsView string            `json:"itemsView"`
	Items     []json.RawMessage `json:"items"`
}

func readNativeTurns(ctx context.Context, server *codexServer, id string, createdAt time.Time) ([]agentrun.NativeTurn, error) {
	seen := make(map[string]bool)
	var output []agentrun.NativeTurn
	cursor := ""
	for {
		page, next, err := readNativeTurnPage(ctx, server, id, cursor, createdAt)
		if err != nil {
			return nil, err
		}
		output = append(output, page...)
		if len(output) > maxNativeTurns {
			return nil, fmt.Errorf("native history exceeds %d turns: %w", maxNativeTurns, agentrun.ErrUnavailable)
		}
		if next == "" {
			return output, nil
		}
		if seen[next] {
			return nil, fmt.Errorf("native history cursor repeated: %w", agentrun.ErrProtocol)
		}
		seen[next], cursor = true, next
	}
}

func readNativeTurnPage(ctx context.Context, server *codexServer, id, cursor string, createdAt time.Time) ([]agentrun.NativeTurn, string, error) {
	params := map[string]any{"threadId": id, "limit": nativePageSize, "sortDirection": "asc", "itemsView": "full"}
	if cursor != "" {
		params["cursor"] = cursor
	}
	var page struct {
		Data []nativeTurn `json:"data"`
		Next string       `json:"nextCursor"`
	}
	if err := historyCall(ctx, server, "thread/turns/list", params, &page); err != nil {
		return nil, "", err
	}
	turns := make([]agentrun.NativeTurn, 0, len(page.Data))
	for i := range page.Data {
		turn, err := parseNativeTurn(&page.Data[i], createdAt)
		if err != nil {
			return nil, "", err
		}
		turns = append(turns, turn)
	}
	return turns, page.Next, nil
}

func parseNativeTurn(source *nativeTurn, created time.Time) (agentrun.NativeTurn, error) {
	out := agentrun.NativeTurn{Ref: source.ID, Status: historyTurnStatus(source.Status), StartedAt: created}
	if source.ItemsView == "notLoaded" || source.ItemsView == "summary" {
		return out, fmt.Errorf("codex returned incomplete history items: %w", agentrun.ErrProtocol)
	}
	if source.StartedAt > 0 {
		out.StartedAt = time.Unix(source.StartedAt, 0).UTC()
	}
	var prompts []string
	for _, raw := range source.Items {
		var tag struct {
			Type string `json:"type"`
		}
		if err := json.Unmarshal(raw, &tag); err != nil {
			return out, fmt.Errorf("decode native turn item: %w", err)
		}
		if tag.Type == "userMessage" {
			prompt, err := historyPrompt(raw)
			if err != nil {
				return out, err
			}
			prompts = append(prompts, prompt)
			continue
		}
		item, err := historyOutput(raw)
		if err != nil {
			return out, err
		}
		if item != nil {
			out.Items = append(out.Items, *item)
		}
	}
	out.Prompt = strings.TrimSpace(strings.Join(prompts, "\n"))
	return out, nil
}

func historyOutput(raw json.RawMessage) (*agentrun.Item, error) {
	var entry codexItem
	if err := json.Unmarshal(raw, &entry); err != nil {
		return nil, fmt.Errorf("decode native history output: %w", err)
	}
	item := codexToItem(&entry, true)
	if item != nil && item.Kind == agentrun.ItemToolCall {
		item.Result = codexJSON(entry.Result)
	}
	return item, nil
}

func historyTurnStatus(status string) agentrun.TurnStatus {
	switch status {
	case "completed":
		return agentrun.TurnCompleted
	case "inProgress", "interrupted":
		return agentrun.TurnInterrupted
	default:
		return agentrun.TurnFailed
	}
}

func historyPrompt(raw json.RawMessage) (string, error) {
	var user struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(raw, &user); err != nil {
		return "", fmt.Errorf("decode native user content: %w", err)
	}
	var parts []string
	for _, block := range user.Content {
		switch block.Type {
		case "text", "input_text", "output_text":
			parts = append(parts, block.Text)
		case "image", "input_image", "localImage":
			parts = append(parts, "［原始图片保存在运行器会话中］")
		}
	}
	return strings.Join(parts, "\n"), nil
}
