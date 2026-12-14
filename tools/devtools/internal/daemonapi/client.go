// Package daemonapi connects to one isolated daemon using public protocols.
package daemonapi

import (
	"context"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"connectrpc.com/grpcreflect"
)

// ToolOrigin follows the renderer's ticket-authenticated stream route.
const ToolOrigin = "tool://batonlab"

// EndpointSchema versions the daemon endpoint written by lab.
const EndpointSchema = 2

// EndpointFilename is written by lab under the instance run directory.
const EndpointFilename = "endpoint.json"

// Endpoint is the versioned local endpoint.json format.
type Endpoint struct {
	Schema         int        `json:"schema"`
	InstanceID     string     `json:"instance_id"`
	Home           string     `json:"home"`
	BaseURL        string     `json:"base_url"`
	WSURL          string     `json:"ws_url"`
	Port           int        `json:"port"`
	Token          string     `json:"token"`
	ToolOrigin     string     `json:"tool_origin"`
	CertPath       string     `json:"cert_path"`
	CertSHA256     string     `json:"cert_sha256"`
	Version        string     `json:"version"`
	Channel        string     `json:"channel"`
	DaemonPID      int        `json:"daemon_pid"`
	LogPath        string     `json:"log_path"`
	StartedAt      time.Time  `json:"started_at"`
	LeaseExpiresAt *time.Time `json:"lease_expires_at"`
}

// ParseEndpoint decodes a lab endpoint and rejects other schema versions.
func ParseEndpoint(data []byte) (*Endpoint, error) {
	var endpoint Endpoint
	if err := json.Unmarshal(data, &endpoint); err != nil {
		return nil, fmt.Errorf("decode daemon endpoint: %w", err)
	}
	if endpoint.Schema != EndpointSchema {
		return nil, fmt.Errorf("unsupported daemon endpoint schema %d, expected %d", endpoint.Schema, EndpointSchema)
	}
	return &endpoint, nil
}

// Client owns authenticated requests and the daemon TLS pin.
type Client struct {
	endpoint *Endpoint
	http     *http.Client
	tls      *tls.Config
}

// New verifies the certificate fingerprint and requires a loopback endpoint.
func New(c *Endpoint, cert string) (*Client, error) {
	base, err := url.Parse(c.BaseURL)
	if err != nil || base.Scheme != "https" || base.User != nil || base.Path != "" ||
		base.RawQuery != "" || base.Fragment != "" || base.Host != net.JoinHostPort("127.0.0.1", strconv.Itoa(c.Port)) {
		return nil, errors.New("invalid daemon loopback endpoint")
	}
	if c.WSURL != "wss://"+base.Host+"/stream" || c.Token == "" {
		return nil, errors.New("invalid daemon stream credentials")
	}
	block, _ := pem.Decode([]byte(cert))
	if block == nil {
		return nil, errors.New("missing daemon certificate")
	}
	sum := sha256.Sum256(block.Bytes)
	if c.CertSHA256 != "sha256/"+base64.StdEncoding.EncodeToString(sum[:]) {
		return nil, errors.New("daemon certificate fingerprint mismatch")
	}
	roots := x509.NewCertPool()
	if !roots.AppendCertsFromPEM([]byte(cert)) {
		return nil, errors.New("invalid daemon certificate")
	}
	tlsConfig := &tls.Config{MinVersion: tls.VersionTLS12, RootCAs: roots}
	httpClient := &http.Client{
		Transport:     &http.Transport{TLSClientConfig: tlsConfig.Clone(), ForceAttemptHTTP2: true},
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	return &Client{endpoint: c, http: httpClient, tls: tlsConfig}, nil
}

// Close releases idle HTTP connections.
func (c *Client) Close() { c.http.CloseIdleConnections() }

// Call sends one authenticated Connect JSON request.
func (c *Client) Call(ctx context.Context, method, input string) (json.RawMessage, string, error) {
	if !strings.Contains(method, "/") {
		method = "batonai.daemon.v1.DaemonService/" + method
	}
	method = strings.TrimPrefix(method, "/")
	valid, err := regexp.MatchString(`^[A-Za-z_][A-Za-z0-9_.]*/[A-Za-z_][A-Za-z0-9_]*$`, method)
	if err != nil || !valid || !json.Valid([]byte(input)) {
		return nil, "", errors.New("expected Service/Method and valid JSON")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint.BaseURL+"/"+method, strings.NewReader(input))
	if err != nil {
		return nil, "", fmt.Errorf("prepare daemon call: %w", err)
	}
	request.Header.Set("Authorization", "Bearer "+c.endpoint.Token)
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Connect-Protocol-Version", "1")
	res, err := c.http.Do(request)
	if err != nil {
		return nil, "", fmt.Errorf("call daemon: %w", err)
	}
	data, readErr := io.ReadAll(io.LimitReader(res.Body, 16*1024*1024))
	if err := errors.Join(readErr, res.Body.Close()); err != nil {
		return nil, "", fmt.Errorf("read daemon response: %w", err)
	}
	traceID := res.Header.Get("X-Trace-Id")
	if res.StatusCode != http.StatusOK {
		return nil, traceID, decodeError(res.StatusCode, res.Status, traceID, data)
	}
	var response struct {
		Code    *int32 `json:"code"`
		Message string `json:"msg"`
		TraceID string `json:"trace_id"`
	}
	if err := json.Unmarshal(data, &response); err != nil {
		return nil, traceID, fmt.Errorf("decode daemon response: %w", err)
	}
	if response.Code == nil {
		return nil, traceID, errors.New("daemon response is missing a business status code")
	}
	if *response.Code != 0 {
		return nil, response.TraceID, &CallError{Code: *response.Code, Message: response.Message, TraceID: response.TraceID}
	}
	return data, response.TraceID, nil
}

// Methods lists reflected services and descriptors, including the field definitions.
func (c *Client) Methods(ctx context.Context) (_ []any, err error) {
	header := http.Header{"Authorization": {"Bearer " + c.endpoint.Token}}
	stream := grpcreflect.NewClient(c.http, c.endpoint.BaseURL).NewStream(ctx, grpcreflect.WithRequestHeaders(header))
	defer func() {
		_, closeErr := stream.Close()
		if closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close reflection stream: %w", closeErr))
		}
	}()
	names, err := stream.ListServices()
	if err != nil {
		return nil, fmt.Errorf("daemon reflection unavailable (requires a dev build): %w", err)
	}
	var services []any
	for _, name := range names {
		files, err := stream.FileContainingSymbol(name)
		if err != nil {
			return nil, fmt.Errorf("reflect service %s: %w", name, err)
		}
		services = append(services, map[string]any{"service": name, "files": files})
	}
	return services, nil
}
