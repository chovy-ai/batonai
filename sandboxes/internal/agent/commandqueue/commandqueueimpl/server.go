package commandqueueimpl

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue"
)

// ServerClient calls the gateway's /v1/commands endpoints with `Authorization: Bearer <BATONAI_SANDBOX_TOKEN>`.
type ServerClient struct {
	httpClient *http.Client
	serverURL  string
	token      string
}

var _ commandqueue.ServerClient = (*ServerClient)(nil)

// NewServerClient constructs the command endpoint client.
func NewServerClient(httpClient *http.Client, serverURL, token string) *ServerClient {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &ServerClient{httpClient: httpClient, serverURL: strings.TrimRight(serverURL, "/"), token: token}
}

type restEnvelope[T any] struct {
	Code int32  `json:"code"`
	Msg  string `json:"msg"`
	Data T      `json:"data"`
}

// int64JSON accepts both a JSON number and the protojson string form of int64.
type int64JSON int64

func (v *int64JSON) UnmarshalJSON(raw []byte) error {
	s := strings.Trim(string(raw), `"`)
	if s == "" || s == "null" {
		*v = 0
		return nil
	}
	n, err := strconv.ParseInt(s, 10, 64)
	if err != nil {
		return fmt.Errorf("decode int64 %s: %w", raw, err)
	}
	*v = int64JSON(n)
	return nil
}

type wireCommand struct {
	ID              string    `json:"id"`
	ConversationID  string    `json:"conversation_id"`
	Seq             int64JSON `json:"seq"`
	Kind            string    `json:"kind"`
	TurnID          string    `json:"turn_id"`
	NativeSessionID string    `json:"native_session_id"`
	Payload         string    `json:"payload"`
}

// Pull returns the sandbox's pending commands (POST /v1/commands/pull).
func (c *ServerClient) Pull(ctx context.Context, limit int) ([]commandqueue.Command, error) {
	var env restEnvelope[struct {
		Commands []wireCommand `json:"commands"`
	}]
	if err := c.post(ctx, "/v1/commands/pull", map[string]int{"limit": limit}, &env); err != nil {
		return nil, fmt.Errorf("pull commands: %w", err)
	}
	if env.Code != 0 {
		return nil, fmt.Errorf("pull commands: code=%d msg=%s", env.Code, env.Msg)
	}
	out := make([]commandqueue.Command, 0, len(env.Data.Commands))
	for i := range env.Data.Commands {
		w := &env.Data.Commands[i]
		out = append(out, commandqueue.Command{
			ID: w.ID, ConversationID: w.ConversationID, Seq: int64(w.Seq), Kind: w.Kind,
			TurnID: w.TurnID, NativeSessionID: w.NativeSessionID, Payload: w.Payload,
		})
	}
	return out, nil
}

// Ack marks stored commands delivered (POST /v1/commands/ack).
func (c *ServerClient) Ack(ctx context.Context, ids []string) error {
	var env restEnvelope[struct{}]
	if err := c.post(ctx, "/v1/commands/ack", map[string][]string{"command_ids": ids}, &env); err != nil {
		return fmt.Errorf("ack commands: %w", err)
	}
	if env.Code != 0 {
		return fmt.Errorf("ack commands: code=%d msg=%s", env.Code, env.Msg)
	}
	return nil
}

// Claim claims a turn command before running it (POST /v1/commands/{id}/claim).
func (c *ServerClient) Claim(ctx context.Context, commandID, instanceID string) (string, error) {
	var env restEnvelope[struct {
		Result string `json:"result"`
	}]
	if err := c.post(ctx, "/v1/commands/"+url.PathEscape(commandID)+"/claim", map[string]string{"instance_id": instanceID}, &env); err != nil {
		return "", fmt.Errorf("claim command: %w", err)
	}
	if env.Code != 0 {
		return "", fmt.Errorf("claim command: code=%d msg=%s", env.Code, env.Msg)
	}
	return env.Data.Result, nil
}

// Fail reports an executor rejection of a claimed turn (POST /v1/commands/{id}/fail).
func (c *ServerClient) Fail(ctx context.Context, commandID string, code int64, msg string) error {
	body := struct {
		Code int64  `json:"code,string"`
		Msg  string `json:"msg"`
	}{Code: code, Msg: msg}
	var env restEnvelope[struct{}]
	if err := c.post(ctx, "/v1/commands/"+url.PathEscape(commandID)+"/fail", body, &env); err != nil {
		return fmt.Errorf("fail command: %w", err)
	}
	if env.Code != 0 {
		return fmt.Errorf("fail command: code=%d msg=%s", env.Code, env.Msg)
	}
	return nil
}

func (c *ServerClient) post(ctx context.Context, path string, payload, out any) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal request: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.serverURL+path, bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.token)
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("send request: %w", err)
	}
	defer func() {
		if closeErr := resp.Body.Close(); closeErr != nil {
			return
		}
	}()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return fmt.Errorf("read response: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("http status %d", resp.StatusCode)
	}
	if err := json.Unmarshal(body, out); err != nil {
		return fmt.Errorf("decode response: %w", err)
	}
	return nil
}
