package resource

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
)

type memStore struct {
	mu      sync.Mutex
	rows    map[string]contract.Resource
	deleted map[string]time.Time
}

func newMemStore() *memStore {
	return &memStore{
		rows:    make(map[string]contract.Resource),
		deleted: make(map[string]time.Time),
	}
}

func (s *memStore) GetResource(_ context.Context, id string) (contract.Resource, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, del := s.deleted[id]; del {
		return contract.Resource{}, false, nil
	}
	r, ok := s.rows[id]
	return r, ok, nil
}

func (s *memStore) BatchGetResources(_ context.Context, ids []string) ([]contract.Resource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]contract.Resource, 0, len(ids))
	for _, id := range ids {
		if _, del := s.deleted[id]; del {
			continue
		}
		if r, ok := s.rows[id]; ok {
			out = append(out, r)
		}
	}
	return out, nil
}

func (s *memStore) FindResourceByDigest(_ context.Context, namespace string, vis contract.Visibility, digest string) (contract.Resource, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id := range s.rows {
		if _, del := s.deleted[id]; del {
			continue
		}
		r := s.rows[id]
		if r.Namespace == namespace && r.Visibility == vis && r.SHA256 == digest {
			return r, true, nil
		}
	}
	return contract.Resource{}, false, nil
}

func (s *memStore) InsertResource(_ context.Context, r *contract.Resource) (contract.Resource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if existing, ok := s.rows[r.ID]; ok {
		return existing, nil
	}
	s.rows[r.ID] = *r
	return *r, nil
}

func (s *memStore) SoftDeleteResource(_ context.Context, id string, deletedAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.rows[id]; ok {
		s.deleted[id] = deletedAt
	}
	return nil
}

type memBlob struct {
	mu       sync.Mutex
	putCount int
	objects  map[string][]byte
	now      time.Time
}

func newMemBlob(now time.Time) *memBlob {
	return &memBlob{objects: make(map[string][]byte), now: now}
}

func (b *memBlob) Put(_ context.Context, vis contract.Visibility, key, _ string, _ int64, body io.Reader) error {
	data, err := io.ReadAll(body)
	if err != nil {
		return err
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	b.putCount++
	b.objects[string(vis)+":"+key] = data
	return nil
}

func (b *memBlob) PresignGet(_ context.Context, key, filename string, ttl time.Duration) (contract.PresignedRequest, error) {
	return contract.PresignedRequest{
		URL:       "https://private.cos.local/" + key + "?filename=" + filename,
		ExpiresAt: b.now.Add(ttl),
	}, nil
}

func (b *memBlob) PublicURL(key string) string {
	return "https://cdn.example.com/" + key
}

type seqIDGen struct {
	mu   sync.Mutex
	next int
}

func (g *seqIDGen) NewID() (string, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.next++
	return fmt.Sprintf("id-%d", g.next), nil
}

type fixedClock struct{ now time.Time }

func (c fixedClock) Now() time.Time { return c.now }

func TestPutDeduplicationAndVisibilityIsolation(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)
	st := newMemStore()
	bl := newMemBlob(now)
	mgr := New(st, bl, &seqIDGen{}, fixedClock{now: now}, Config{})

	content := []byte("hello batonai resource")
	sum := sha256.Sum256(content)
	wantDigest := hex.EncodeToString(sum[:])

	first, err := mgr.Put(t.Context(), &contract.PutInput{
		Namespace:  "workspace",
		Name:       "note.txt",
		MimeType:   "text/plain",
		Size:       int64(len(content)),
		Visibility: contract.VisibilityPrivate,
		Meta:       json.RawMessage(`{"lines":1}`),
		Body:       bytes.NewReader(content),
	})
	if err != nil {
		t.Fatalf("first Put failed: %v", err)
	}
	if first.Resource.SHA256 != wantDigest || bl.putCount != 1 {
		t.Fatalf("unexpected first put result: sha=%s putCount=%d", first.Resource.SHA256, bl.putCount)
	}
	if first.AccessURLExpiresAt == nil || !first.AccessURLExpiresAt.Equal(now.Add(DefaultAccessURLTTL)) {
		t.Fatalf("private resource should have signed URL expiry, got %+v", first.AccessURLExpiresAt)
	}

	// Same namespace + visibility + content must deduplicate without another COS Put.
	second, err := mgr.Put(t.Context(), &contract.PutInput{
		Namespace:  "workspace",
		Name:       "note-copy.txt",
		MimeType:   "text/plain",
		Visibility: contract.VisibilityPrivate,
		Body:       bytes.NewReader(content),
	})
	if err != nil {
		t.Fatalf("second Put failed: %v", err)
	}
	if bl.putCount != 1 || second.Resource.ObjectKey != first.Resource.ObjectKey || second.Resource.ID == first.Resource.ID {
		t.Fatalf("expected deduplicated object key with new id: putCount=%d first=%+v second=%+v", bl.putCount, first, second)
	}

	// Same content in public bucket must NOT reuse private bucket object.
	pub, err := mgr.Put(t.Context(), &contract.PutInput{
		Namespace:  "workspace",
		Name:       "public-note.txt",
		MimeType:   "text/plain",
		Visibility: contract.VisibilityPublic,
		Body:       bytes.NewReader(content),
	})
	if err != nil {
		t.Fatalf("public Put failed: %v", err)
	}
	if bl.putCount != 2 {
		t.Fatalf("expected public Put to write to public bucket, putCount=%d", bl.putCount)
	}
	if pub.AccessURLExpiresAt != nil || pub.AccessURL != "https://cdn.example.com/"+pub.Resource.ObjectKey {
		t.Fatalf("unexpected public access URL: url=%q exp=%v", pub.AccessURL, pub.AccessURLExpiresAt)
	}
}

func TestGetBatchAndSoftDelete(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)
	st := newMemStore()
	bl := newMemBlob(now)
	mgr := New(st, bl, &seqIDGen{}, fixedClock{now: now}, Config{})

	r1, err := mgr.Put(t.Context(), &contract.PutInput{
		Namespace: "agent",
		Name:      "avatar.png",
		MimeType:  "image/png",
		Body:      bytes.NewReader([]byte("png-1")),
	})
	if err != nil {
		t.Fatalf("Put r1: %v", err)
	}
	r2, err := mgr.Put(t.Context(), &contract.PutInput{
		Namespace:  "agent",
		Name:       "avatar2.png",
		MimeType:   "image/png",
		Visibility: contract.VisibilityPublic,
		Body:       bytes.NewReader([]byte("png-2")),
	})
	if err != nil {
		t.Fatalf("Put r2: %v", err)
	}

	got, err := mgr.GetResource(t.Context(), r1.Resource.ID)
	if err != nil || got.Resource.ID != r1.Resource.ID {
		t.Fatalf("GetResource = (%+v, %v)", got, err)
	}
	batch, err := mgr.BatchGetResources(t.Context(), []string{r1.Resource.ID, r2.Resource.ID, "missing"})
	if err != nil || len(batch) != 2 {
		t.Fatalf("BatchGetResources = (len=%d, err=%v), want len=2", len(batch), err)
	}

	if err := mgr.DeleteResource(t.Context(), r1.Resource.ID); err != nil {
		t.Fatalf("DeleteResource: %v", err)
	}
	if err := mgr.DeleteResource(t.Context(), r1.Resource.ID); err != nil {
		t.Fatalf("second DeleteResource should be idempotent: %v", err)
	}
	if _, err := mgr.GetResource(t.Context(), r1.Resource.ID); !errors.Is(err, contract.ErrResourceNotFound) {
		t.Fatalf("expected ErrResourceNotFound after delete, got %v", err)
	}
}

func TestValidationRejectsBadInputs(t *testing.T) {
	t.Parallel()
	if err := ValidateCommonFields("../escape", "a.png", "image/png", nil); !errors.Is(err, contract.ErrInvalidArgument) {
		t.Fatalf("expected invalid namespace error, got %v", err)
	}
	if err := ValidateCommonFields("workspace", "dir/a.png", "image/png", nil); !errors.Is(err, contract.ErrInvalidArgument) {
		t.Fatalf("expected invalid name error, got %v", err)
	}
	if err := ValidateCommonFields("workspace", "a.png", "not-a-mime", nil); !errors.Is(err, contract.ErrInvalidArgument) {
		t.Fatalf("expected invalid mime error, got %v", err)
	}
	if err := ValidateMeta(json.RawMessage(`[1,2,3]`)); !errors.Is(err, contract.ErrInvalidArgument) {
		t.Fatalf("expected invalid meta array error, got %v", err)
	}
	if err := ValidateSHA256("UPPERCASE"); !errors.Is(err, contract.ErrInvalidArgument) {
		t.Fatalf("expected invalid sha256 error, got %v", err)
	}
}
