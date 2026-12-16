// Package agent37 implements the Agent37 Cloud REST API sandbox vendor adapter.
package agent37

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/biz"
)

const defaultBaseURL = "https://api.agent37.com"

// Config configures Agent37 Cloud REST API authentication and defaults.
type Config struct {
	BaseURL         string
	APIKey          string
	DefaultTemplate string
	HTTPClient      *http.Client
}

// Client implements biz.Vendor against Agent37's /v1/instances REST API.
type Client struct {
	baseURL         string
	apiKey          string
	defaultTemplate string
	httpClient      *http.Client
}

var _ biz.Vendor = (*Client)(nil)

// New creates an Agent37 vendor adapter.
func New(cfg Config) *Client {
	baseURL := strings.TrimRight(cfg.BaseURL, "/")
	if baseURL == "" {
		baseURL = defaultBaseURL
	}
	tpl := cfg.DefaultTemplate
	if tpl == "" {
		tpl = "batonai-agent"
	}
	httpClient := cfg.HTTPClient
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 45 * time.Second}
	}
	return &Client{
		baseURL:         baseURL,
		apiKey:          cfg.APIKey,
		defaultTemplate: tpl,
		httpClient:      httpClient,
	}
}

// Name returns the canonical vendor identifier ("agent37").
func (c *Client) Name() string { return contract.VendorAgent37 }

type instanceResponse struct {
	ID         string `json:"id"`
	InstanceID string `json:"instance_id"`
	URL        string `json:"url"`
	PublicURL  string `json:"public_url"`
	Status     string `json:"status"`
}

func (r *instanceResponse) resolveID() string {
	if r.ID != "" {
		return r.ID
	}
	return r.InstanceID
}

func (r *instanceResponse) resolveURL() string {
	if r.URL != "" {
		return r.URL
	}
	return r.PublicURL
}

// CreateInstance provisions a new Agent37 sandbox instance from the configured template.
func (c *Client) CreateInstance(ctx context.Context, req *biz.VendorCreateRequest) (biz.VendorInstance, error) {
	tpl := req.Template
	if tpl == "" {
		tpl = c.defaultTemplate
	}
	payload := map[string]any{
		"name":     req.Name,
		"template": tpl,
		"env":      req.Env,
	}
	if req.InstanceType != "" {
		payload["type"] = req.InstanceType
	}
	if req.MountPath != "" {
		payload["mount_path"] = req.MountPath
	}
	var resp instanceResponse
	if err := c.doJSON(ctx, http.MethodPost, "/v1/instances", payload, &resp); err != nil {
		return biz.VendorInstance{}, fmt.Errorf("agent37 create instance: %w", err)
	}
	id := resp.resolveID()
	endpoint := resp.resolveURL()
	if endpoint == "" && id != "" {
		endpoint = "https://" + id + ".agent37.app"
	}
	return biz.VendorInstance{
		VendorInstanceID: id,
		EndpointURL:      strings.TrimRight(endpoint, "/"),
		Status:           resp.Status,
	}, nil
}

// StartInstance wakes a stopped or sleeping Agent37 sandbox instance.
func (c *Client) StartInstance(ctx context.Context, vendorInstanceID string) (biz.VendorInstance, error) {
	var resp instanceResponse
	if err := c.doJSON(ctx, http.MethodPost, "/v1/instances/"+vendorInstanceID+"/start", nil, &resp); err != nil {
		return biz.VendorInstance{}, fmt.Errorf("agent37 start instance %s: %w", vendorInstanceID, err)
	}
	endpoint := resp.resolveURL()
	if endpoint == "" {
		endpoint = "https://" + vendorInstanceID + ".agent37.app"
	}
	return biz.VendorInstance{
		VendorInstanceID: vendorInstanceID,
		EndpointURL:      strings.TrimRight(endpoint, "/"),
		Status:           resp.Status,
	}, nil
}

// DeleteInstance permanently removes an Agent37 sandbox instance.
func (c *Client) DeleteInstance(ctx context.Context, vendorInstanceID string) error {
	if err := c.doJSON(ctx, http.MethodDelete, "/v1/instances/"+vendorInstanceID, nil, nil); err != nil {
		return fmt.Errorf("agent37 delete instance %s: %w", vendorInstanceID, err)
	}
	return nil
}

func (c *Client) doJSON(ctx context.Context, method, path string, body any, out any) error {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal agent37 request: %w", err)
		}
		reader = bytes.NewReader(raw)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, reader)
	if err != nil {
		return fmt.Errorf("build agent37 request: %w", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if c.apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.apiKey)
		req.Header.Set("X-Agent37-Key", c.apiKey)
	}
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("call agent37 api: %w", err)
	}
	defer func() {
		if closeErr := resp.Body.Close(); closeErr != nil {
			return
		}
	}()
	rawResp, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return fmt.Errorf("read agent37 response: %w", err)
	}
	if resp.StatusCode == http.StatusNotFound {
		return fmt.Errorf("agent37 api status %d: %w", resp.StatusCode, biz.ErrVendorInstanceNotFound)
	}
	if resp.StatusCode >= 400 {
		return fmt.Errorf("agent37 api status %d: %s", resp.StatusCode, strings.TrimSpace(string(rawResp)))
	}
	if out != nil && len(rawResp) > 0 {
		if err := json.Unmarshal(rawResp, out); err != nil {
			return fmt.Errorf("decode agent37 response: %w", err)
		}
	}
	return nil
}
