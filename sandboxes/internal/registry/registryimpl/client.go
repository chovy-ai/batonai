// Package registryimpl implements the Connect client for SandboxRegistryService.
package registryimpl

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

// Client calls SandboxRegistryService with Bearer token authentication.
type Client struct {
	rpc   sandboxv1connect.SandboxRegistryServiceClient
	token string
}

var _ registry.Client = (*Client)(nil)

// New constructs a SandboxRegistryService client targeting serverURL.
func New(httpClient connect.HTTPClient, serverURL, token string) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	rpc := sandboxv1connect.NewSandboxRegistryServiceClient(
		httpClient,
		serverURL,
		connect.WithProtoJSON(),
	)
	return &Client{rpc: rpc, token: token}
}

// Register announces this sandbox process to the server and returns its assigned sandbox_id.
func (c *Client) Register(ctx context.Context, kind, version string, protocol uint32, diskID string) (string, error) {
	req := connect.NewRequest(&sandboxv1.RegisterRequest{
		Kind:     kind,
		Version:  version,
		Protocol: protocol,
		DiskId:   diskID,
	})
	req.Header().Set("Authorization", "Bearer "+c.token)
	res, err := c.rpc.Register(ctx, req)
	if err != nil {
		if isPermanentConnectError(err) {
			return "", fmt.Errorf("%w: %w", registry.ErrRejected, err)
		}
		return "", fmt.Errorf("register sandbox: %w", err)
	}
	msg := res.Msg
	if msg.GetCode() != 0 {
		return "", fmt.Errorf("%w: code=%d msg=%s", registry.ErrRejected, msg.GetCode(), msg.GetMsg())
	}
	sandboxID := msg.GetData().GetSandboxId()
	if sandboxID == "" {
		return "", errors.New("register sandbox: server returned empty sandbox_id")
	}
	return sandboxID, nil
}

// ReportStatus sends the latest sandbox lifecycle and idle state to the server.
func (c *Client) ReportStatus(ctx context.Context, status runtime.Status) error {
	req := connect.NewRequest(&sandboxv1.ReportStatusRequest{
		Status: &sandboxv1.SandboxStatus{
			Status: status.Status,
			Idle:   status.Idle,
			Reason: status.Reason,
		},
	})
	req.Header().Set("Authorization", "Bearer "+c.token)
	res, err := c.rpc.ReportStatus(ctx, req)
	if err != nil {
		return fmt.Errorf("report sandbox status: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("report sandbox status: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	return nil
}

func isPermanentConnectError(err error) bool {
	code := connect.CodeOf(err)
	return code == connect.CodeInvalidArgument ||
		code == connect.CodeFailedPrecondition ||
		code == connect.CodeUnimplemented ||
		code == connect.CodePermissionDenied
}
