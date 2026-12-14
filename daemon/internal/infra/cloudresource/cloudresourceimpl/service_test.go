package cloudresourceimpl

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
)

type dataDir string

func (d dataDir) Data() string { return string(d) }

type cloud string

func (c cloud) CloudSettings() config.Cloud { return config.Cloud{ServerURL: string(c)} }

type fakeServer struct {
	content   map[string]string
	corrupt   bool
	requests  atomic.Int32
	downloads atomic.Int32
	srv       *httptest.Server
}

func newFakeServer(t *testing.T, content map[string]string) *fakeServer {
	t.Helper()
	f := &fakeServer{content: content}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/resources/batch-get", func(w http.ResponseWriter, r *http.Request) {
		f.requests.Add(1)
		var in struct {
			ResourceIDs []string `json:"resource_ids"`
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		resources := []map[string]string{}
		for _, id := range in.ResourceIDs {
			body, ok := f.content[id]
			if !ok {
				continue
			}
			sum := sha256.Sum256([]byte(body))
			resources = append(resources, map[string]string{
				"id": id, "size": strconv.Itoa(len(body)), "sha256": hex.EncodeToString(sum[:]),
				"access_url": f.srv.URL + "/objects/" + id,
			})
		}
		if err := json.NewEncoder(w).Encode(map[string]any{"code": 0, "msg": "ok", "trace_id": "t", "data": map[string]any{"resources": resources}}); err != nil {
			t.Errorf("encode batch-get: %v", err)
		}
	})
	mux.HandleFunc("GET /objects/{id}", func(w http.ResponseWriter, r *http.Request) {
		f.downloads.Add(1)
		body := f.content[r.PathValue("id")]
		if f.corrupt {
			body = strings.ToUpper(body)
		}
		if _, err := io.WriteString(w, body); err != nil {
			t.Errorf("write object: %v", err)
		}
	})
	f.srv = httptest.NewServer(mux)
	t.Cleanup(f.srv.Close)
	return f
}

func newService(t *testing.T, server string) (*Service, string) {
	t.Helper()
	dir := t.TempDir()
	return New(dataDir(dir), cloud(server), slog.New(slog.DiscardHandler)), filepath.Join(dir, "attachments")
}

func TestFetchDownloadsVerifiesAndCaches(t *testing.T) {
	t.Parallel()
	f := newFakeServer(t, map[string]string{"res_a": "hello", "res_b": "world!"})
	s, cache := newService(t, f.srv.URL+"/")

	paths, err := s.Fetch(t.Context(), []string{"res_a", "res_b", "res_a"})
	if err != nil {
		t.Fatalf("fetch: %v", err)
	}
	want := []string{filepath.Join(cache, "res_a"), filepath.Join(cache, "res_b"), filepath.Join(cache, "res_a")}
	for i := range want {
		if paths[i] != want[i] {
			t.Fatalf("path %d = %q, want %q", i, paths[i], want[i])
		}
	}
	got, err := os.ReadFile(paths[1])
	if err != nil || string(got) != "world!" {
		t.Fatalf("cached content = %q, %v", got, err)
	}
	if f.requests.Load() != 1 || f.downloads.Load() != 2 {
		t.Fatalf("requests = %d, downloads = %d; want 1 and 2", f.requests.Load(), f.downloads.Load())
	}

	if _, err := s.Fetch(t.Context(), []string{"res_b"}); err != nil {
		t.Fatalf("fetch cached: %v", err)
	}
	if f.requests.Load() != 1 || f.downloads.Load() != 2 {
		t.Fatalf("a cached resource reached the server: requests = %d, downloads = %d", f.requests.Load(), f.downloads.Load())
	}
}

func TestFetchRejectsMismatchedContent(t *testing.T) {
	t.Parallel()
	f := newFakeServer(t, map[string]string{"res_a": "hello"})
	f.corrupt = true
	s, cache := newService(t, f.srv.URL)

	if _, err := s.Fetch(t.Context(), []string{"res_a"}); err == nil || !strings.Contains(err.Error(), "SHA-256") {
		t.Fatalf("fetch corrupt = %v, want a SHA-256 mismatch", err)
	}
	entries, err := os.ReadDir(cache)
	if err != nil {
		t.Fatalf("read cache: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("cache keeps %d entries after a failed download", len(entries))
	}
}

func TestFetchFailures(t *testing.T) {
	t.Parallel()
	f := newFakeServer(t, map[string]string{"res_a": "hello"})
	for name, tc := range map[string]struct {
		server string
		ids    []string
		want   string
	}{
		"not configured": {"", []string{"res_a"}, "not configured"},
		"missing":        {f.srv.URL, []string{"res_x"}, "not found"},
		"unsafe id":      {f.srv.URL, []string{"../etc"}, "not a valid resource ID"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			s, _ := newService(t, tc.server)
			if _, err := s.Fetch(t.Context(), tc.ids); err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("fetch = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestFetchWithoutAttachmentsDoesNoIO(t *testing.T) {
	t.Parallel()
	s, cache := newService(t, "")
	paths, err := s.Fetch(t.Context(), nil)
	if err != nil || len(paths) != 0 {
		t.Fatalf("fetch nothing = %v, %v", paths, err)
	}
	if _, err := os.Stat(cache); !os.IsNotExist(err) {
		t.Fatalf("cache directory created without a download: %v", err)
	}
}
