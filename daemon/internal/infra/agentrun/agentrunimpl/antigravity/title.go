package antigravity

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
)

// GenerateTitle opens an ephemeral ACP session in an empty temp workspace with no MCP servers,
// supplies adapter.TitleInstructions via systemPrompt.append, and rejects any tool permissions.
func (a *Adapter) GenerateTitle(ctx context.Context, model, query string) (_ string, err error) {
	payload, err := encodeTitlePayload(query)
	if err != nil {
		return "", err
	}
	_, s, err := a.getServer(ctx)
	if err != nil {
		return "", err
	}
	dir, err := os.MkdirTemp("", "baton-antigravity-title-")
	if err != nil {
		return "", fmt.Errorf("create title workspace: %w", err)
	}
	defer func() {
		if cleanupErr := os.RemoveAll(dir); cleanupErr != nil {
			err = errors.Join(err, fmt.Errorf("remove title workspace: %w", cleanupErr))
		}
	}()

	runCtx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()

	sid, err := openTitleSession(runCtx, s, dir)
	if err != nil {
		return "", err
	}
	defer func() {
		if _, closeErr := s.call(context.WithoutCancel(ctx), "session/close", map[string]any{"sessionId": sid}); closeErr != nil {
			a.logger.DebugContext(ctx, "close antigravity title session", "session_id", sid, "error", closeErr)
		}
	}()

	if model != "" {
		if _, err := s.call(runCtx, "session/set_config_option", map[string]any{
			"sessionId": sid,
			"configId":  "model",
			"value":     model,
		}); err != nil {
			a.logger.DebugContext(ctx, "set antigravity title model", "model", model, "error", err)
		}
	}

	h := &titleHandler{server: s, logger: a.logger}
	if err := s.attach(sid, h); err != nil {
		return "", err
	}
	defer s.detach(sid, h)

	_, err = s.call(runCtx, "session/prompt", map[string]any{
		"sessionId": sid,
		"prompt":    []map[string]any{{"type": "text", "text": string(payload)}},
	})
	if err != nil {
		return "", fmt.Errorf("generate antigravity title: %w", err)
	}
	return cleanTitleOutput(h.text())
}

func encodeTitlePayload(query string) ([]byte, error) {
	cleaned := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, query)
	words := []rune(strings.Join(strings.Fields(cleaned), " "))
	if len(words) == 0 {
		return nil, errors.New("no text to summarize")
	}
	payload, err := json.Marshal(map[string]string{"first_user_message": string(words[:min(len(words), 800)])})
	if err != nil {
		return nil, fmt.Errorf("encode quoted title source: %w", err)
	}
	return payload, nil
}

func openTitleSession(ctx context.Context, s *acpServer, dir string) (string, error) {
	raw, err := s.call(ctx, "session/new", map[string]any{
		"cwd":        dir,
		"mcpServers": []any{},
		"_meta": map[string]any{
			"antigravity": map[string]any{
				"systemPrompt": map[string]any{
					"append": adapter.TitleInstructions,
				},
			},
		},
	})
	if err != nil {
		return "", fmt.Errorf("open antigravity title session: %w", err)
	}
	var resp acpSessionResult
	if err := json.Unmarshal(raw, &resp); err != nil || resp.SessionID == "" {
		return "", fmt.Errorf("parse antigravity title session: %w", err)
	}
	return resp.SessionID, nil
}

func cleanTitleOutput(raw string) (string, error) {
	title := strings.Trim(strings.TrimSpace(raw), "\"'`“”‘’ ")
	if title == "" || strings.ContainsAny(title, "\r\n") {
		return "", errors.New("provider returned no single-line title")
	}
	runes := []rune(title)
	return strings.TrimSpace(string(runes[:min(len(runes), 48)])), nil
}

type titleHandler struct {
	server *acpServer
	logger *slog.Logger
	mu     sync.Mutex
	buf    strings.Builder
}

func (h *titleHandler) notify(method string, params json.RawMessage) {
	if method != "session/update" {
		return
	}
	var env struct {
		Update struct {
			SessionUpdate string           `json:"sessionUpdate"`
			Content       *acpContentBlock `json:"content"`
		} `json:"update"`
	}
	if err := json.Unmarshal(params, &env); err != nil {
		return
	}
	if env.Update.SessionUpdate == "agent_message_chunk" && env.Update.Content != nil && env.Update.Content.Type == "text" {
		h.mu.Lock()
		h.buf.WriteString(env.Update.Content.Text)
		h.mu.Unlock()
	}
}

func (h *titleHandler) request(id json.RawMessage, method string, _ json.RawMessage) {
	if method == "session/request_permission" {
		if err := h.server.reply(id, map[string]any{"outcome": map[string]any{"outcome": "cancelled"}}); err != nil && h.logger != nil {
			h.logger.Debug("cancel permission in antigravity title session", "error", err)
		}
		return
	}
	h.server.replyError(id, "title session does not accept "+method)
}

func (*titleHandler) serverExited(error) {}

func (h *titleHandler) text() string {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.buf.String()
}
