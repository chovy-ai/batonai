// Package registryimpl implements the REST client for sandbox registration and status reporting.
package registryimpl

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/errs"
)

// codeSandboxNotFound matches server sandbox.ErrNotFound (302001). A freshly provisioned
// sandbox can boot and call Register before the server commits the sandbox row, so it is retried.
const codeSandboxNotFound int32 = 302001

// Client calls the cloud server's public REST sandbox endpoints (/v1/sandboxes/...)
// authenticated with `Authorization: Bearer <BATONAI_SANDBOX_TOKEN>` (docs/server-design.md S25).
type Client struct {
	httpClient *http.Client
	serverURL  string
	token      string

	mu        sync.RWMutex
	sandboxID string
}

var _ registry.Client = (*Client)(nil)

// New constructs a REST registry client targeting the cloud gateway.
func New(httpClient *http.Client, serverURL, token string) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	return &Client{
		httpClient: httpClient,
		serverURL:  strings.TrimRight(serverURL, "/"),
		token:      token,
	}
}

type restEnvelope[T any] struct {
	Code    int32  `json:"code"`
	Msg     string `json:"msg"`
	TraceID string `json:"trace_id"`
	Data    T      `json:"data"`
}

// Register announces this sandbox process via POST /v1/sandboxes/register and stores sandbox_id.
func (c *Client) Register(ctx context.Context, kind, version string, protocol uint32, diskID string) (string, error) {
	body := struct {
		Kind     string `json:"kind"`
		Version  string `json:"version"`
		Protocol uint32 `json:"protocol"`
		DiskID   string `json:"disk_id"`
	}{
		Kind:     kind,
		Version:  version,
		Protocol: protocol,
		DiskID:   diskID,
	}
	var env restEnvelope[struct {
		SandboxID string `json:"sandbox_id"`
	}]
	if err := c.postJSON(ctx, "/v1/sandboxes/register", body, &env); err != nil {
		return "", fmt.Errorf("register sandbox: %w", err)
	}
	if env.Code != 0 {
		if env.Code == codeSandboxNotFound {
			return "", fmt.Errorf("register sandbox: %w (code=%d msg=%s)", registry.ErrNotFound, env.Code, env.Msg)
		}
		if isRetryableRegisterCode(env.Code) {
			return "", fmt.Errorf("register sandbox: transient server error code=%d msg=%s", env.Code, env.Msg)
		}
		return "", fmt.Errorf("%w: code=%d msg=%s", registry.ErrRejected, env.Code, env.Msg)
	}
	if env.Data.SandboxID == "" {
		return "", errors.New("register sandbox: server returned empty sandbox_id")
	}
	c.mu.Lock()
	c.sandboxID = env.Data.SandboxID
	c.mu.Unlock()
	return env.Data.SandboxID, nil
}

// ReportStatus sends lifecycle and idle changes via POST /v1/sandboxes/{sandbox_id}/status.
func (c *Client) ReportStatus(ctx context.Context, status runtime.Status) error {
	c.mu.RLock()
	sandboxID := c.sandboxID
	c.mu.RUnlock()
	if sandboxID == "" {
		return errors.New("report sandbox status: sandbox_id not registered yet")
	}
	body := struct {
		Status string `json:"status"`
		Idle   bool   `json:"idle"`
		Reason string `json:"reason"`
	}{
		Status: status.Status,
		Idle:   status.Idle,
		Reason: status.Reason,
	}
	var env restEnvelope[struct{}]
	if err := c.postJSON(ctx, "/v1/sandboxes/"+sandboxID+"/status", body, &env); err != nil {
		return fmt.Errorf("report sandbox status: %w", err)
	}
	if env.Code != 0 {
		return fmt.Errorf("report sandbox status: code=%d msg=%s", env.Code, env.Msg)
	}
	return nil
}

func isRetryableRegisterCode(code int32) bool {
	switch code {
	case codeSandboxNotFound,
		errs.ErrInternal.Code(),
		errs.ErrTimeout.Code(),
		errs.ErrUnavailable.Code():
		return true
	default:
		return false
	}
}

func (c *Client) postJSON(ctx context.Context, path string, payload any, out any) error {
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
	respBody, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return fmt.Errorf("read response: %w", err)
	}
	if resp.StatusCode >= 400 && resp.StatusCode < 500 {
		return fmt.Errorf("%w: http status %d", registry.ErrRejected, resp.StatusCode)
	}
	if resp.StatusCode >= 500 {
		return fmt.Errorf("server http status %d", resp.StatusCode)
	}
	if err := json.Unmarshal(respBody, out); err != nil {
		return fmt.Errorf("decode response: %w", err)
	}
	return nil
}
