// Package cloudresourceimpl downloads cloud resources into the daemon's data directory.
package cloudresourceimpl

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/cloudresource"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
)

// batchGetPath is the server endpoint that returns resources with signed access URLs.
const batchGetPath = "/v1/resources/batch-get"

// requestTimeout bounds the metadata request; downloads are bounded only by the caller's context.
const requestTimeout = 30 * time.Second

// validID keeps a resource ID usable as a file name in the cache.
var validID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)

// Location supplies the daemon's private data directory.
type Location interface {
	Data() string
}

// Settings supplies the cloud server location.
type Settings interface {
	CloudSettings() config.Cloud
}

// Service fetches resources into <data>/attachments/<resource_id>.
type Service struct {
	dir    string
	server string
	client *http.Client
	logger *slog.Logger
}

var _ cloudresource.Service = (*Service)(nil)

// ProviderSet binds the cloud resource contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(cloudresource.Service), new(*Service)))

// New reads the server URL from cfg without IO.
func New(loc Location, cfg Settings, logger *slog.Logger) *Service {
	return &Service{
		dir:    filepath.Join(loc.Data(), "attachments"),
		server: strings.TrimRight(cfg.CloudSettings().ServerURL, "/"),
		client: &http.Client{},
		logger: logger.With("module", "cloudresource"),
	}
}

// resource is the part of the server's Resource message that a download needs. protojson writes
// int64 as a JSON string.
type resource struct {
	ID        string `json:"id"`
	Size      int64  `json:"size,string"`
	SHA256    string `json:"sha256"`
	AccessURL string `json:"access_url"`
}

// envelope is the server's response body (architecture §3.1).
type envelope struct {
	Code    int32  `json:"code"`
	Msg     string `json:"msg"`
	TraceID string `json:"trace_id"`
	Data    struct {
		Resources []resource `json:"resources"`
	} `json:"data"`
}

// Fetch implements cloudresource.Service.
func (s *Service) Fetch(ctx context.Context, resourceIDs []string) ([]string, error) {
	paths := make([]string, len(resourceIDs))
	missing := make([]string, 0, len(resourceIDs))
	seen := map[string]bool{}
	for i, id := range resourceIDs {
		if !validID.MatchString(id) {
			return nil, fmt.Errorf("check resource ID %q: not a valid resource ID", id)
		}
		paths[i] = filepath.Join(s.dir, id)
		if _, err := os.Stat(paths[i]); err == nil {
			continue
		} else if !errors.Is(err, fs.ErrNotExist) {
			return nil, fmt.Errorf("check cached resource %s: %w", id, err)
		}
		if !seen[id] {
			missing = append(missing, id)
			seen[id] = true
		}
	}
	if len(missing) == 0 {
		return paths, nil
	}
	if s.server == "" {
		return nil, errors.New("fetch cloud resources: cloud.server_url is not configured")
	}
	resources, err := s.batchGet(ctx, missing)
	if err != nil {
		return nil, err
	}
	byID := make(map[string]*resource, len(resources))
	for i := range resources {
		byID[resources[i].ID] = &resources[i]
	}
	if err := os.MkdirAll(s.dir, 0o700); err != nil {
		return nil, fmt.Errorf("create resource cache directory: %w", err)
	}
	for _, id := range missing {
		r, ok := byID[id]
		if !ok {
			return nil, fmt.Errorf("fetch cloud resource %s: not found on the server", id)
		}
		if err := s.download(ctx, r); err != nil {
			return nil, err
		}
	}
	return paths, nil
}

// batchGet reads the resources and their signed access URLs.
func (s *Service) batchGet(ctx context.Context, ids []string) ([]resource, error) {
	body, err := json.Marshal(map[string][]string{"resource_ids": ids})
	if err != nil {
		return nil, fmt.Errorf("encode resource request: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, requestTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.server+batchGetPath, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build resource request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request cloud resources: %w", err)
	}
	defer s.closeBody(ctx, resp.Body)
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("request cloud resources: server answered HTTP %d", resp.StatusCode)
	}
	var out envelope
	if err := json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(&out); err != nil {
		return nil, fmt.Errorf("decode cloud resources: %w", err)
	}
	if out.Code != 0 {
		return nil, fmt.Errorf("request cloud resources: server code %d (trace %s)", out.Code, out.TraceID)
	}
	return out.Data.Resources, nil
}

// download writes r to a temporary file, checks its size and SHA-256, then renames it into the
// cache so a reader never sees a partial file.
func (s *Service) download(ctx context.Context, r *resource) (err error) {
	if r.AccessURL == "" || r.Size < 0 {
		return fmt.Errorf("download cloud resource %s: no access URL or size", r.ID)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, r.AccessURL, nil)
	if err != nil {
		return fmt.Errorf("build download of %s: %w", r.ID, err)
	}
	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("download cloud resource %s: %w", r.ID, err)
	}
	defer s.closeBody(ctx, resp.Body)
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("download cloud resource %s: HTTP %d", r.ID, resp.StatusCode)
	}
	temp, err := os.CreateTemp(s.dir, ".download-*")
	if err != nil {
		return fmt.Errorf("create download file: %w", err)
	}
	closed := false
	defer func() {
		if err == nil {
			return
		}
		if !closed {
			err = errors.Join(err, temp.Close())
		}
		if remove := os.Remove(temp.Name()); remove != nil && !errors.Is(remove, os.ErrNotExist) {
			err = errors.Join(err, remove)
		}
	}()
	hash := sha256.New()
	written, err := io.Copy(io.MultiWriter(temp, hash), io.LimitReader(resp.Body, r.Size+1))
	if err != nil {
		return fmt.Errorf("download cloud resource %s: %w", r.ID, err)
	}
	if written != r.Size {
		return fmt.Errorf("download cloud resource %s: got %d bytes, want %d", r.ID, written, r.Size)
	}
	if sum := hex.EncodeToString(hash.Sum(nil)); !strings.EqualFold(sum, r.SHA256) {
		return fmt.Errorf("download cloud resource %s: SHA-256 does not match", r.ID)
	}
	closed = true
	if err = temp.Close(); err != nil {
		return fmt.Errorf("close download of %s: %w", r.ID, err)
	}
	if err = os.Rename(temp.Name(), filepath.Join(s.dir, r.ID)); err != nil {
		return fmt.Errorf("store cloud resource %s: %w", r.ID, err)
	}
	s.logger.DebugContext(ctx, "cloud resource downloaded", "resource_id", r.ID, "size", r.Size)
	return nil
}

// closeBody closes a response body that was read or abandoned; a failure only loses the connection.
func (s *Service) closeBody(ctx context.Context, body io.Closer) {
	if err := body.Close(); err != nil {
		s.logger.DebugContext(ctx, "close cloud resource response", "error", err)
	}
}
