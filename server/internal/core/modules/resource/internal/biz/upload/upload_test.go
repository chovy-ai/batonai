package upload

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
	bizresource "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/resource"
)

const testDigest = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

type memUploadStore struct {
	mu        sync.Mutex
	uploads   map[string]Record
	resources map[string]contract.Resource
}

func newMemUploadStore() *memUploadStore {
	return &memUploadStore{
		uploads:   make(map[string]Record),
		resources: make(map[string]contract.Resource),
	}
}

func (s *memUploadStore) GetResource(_ context.Context, id string) (contract.Resource, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.resources[id]
	return r, ok, nil
}

func (s *memUploadStore) BatchGetResources(_ context.Context, ids []string) ([]contract.Resource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]contract.Resource, 0, len(ids))
	for _, id := range ids {
		if r, ok := s.resources[id]; ok {
			out = append(out, r)
		}
	}
	return out, nil
}

func (s *memUploadStore) FindResourceByDigest(_ context.Context, namespace string, vis contract.Visibility, digest string) (contract.Resource, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id := range s.resources {
		r := s.resources[id]
		if r.Namespace == namespace && r.Visibility == vis && r.SHA256 == digest {
			return r, true, nil
		}
	}
	return contract.Resource{}, false, nil
}

func (s *memUploadStore) InsertResource(_ context.Context, r *contract.Resource) (contract.Resource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.resources[r.ID] = *r
	return *r, nil
}

func (s *memUploadStore) SoftDeleteResource(_ context.Context, id string, _ time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.resources, id)
	return nil
}

func (s *memUploadStore) GetUpload(_ context.Context, id string) (Record, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.uploads[id]
	return rec, ok, nil
}

func (s *memUploadStore) GetUploadByResourceID(_ context.Context, resourceID string) (Record, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id := range s.uploads {
		rec := s.uploads[id]
		if rec.ResourceID == resourceID {
			return rec, true, nil
		}
	}
	return Record{}, false, nil
}

func (s *memUploadStore) FindPendingUploadByDigest(_ context.Context, namespace string, vis contract.Visibility, digest string, now time.Time) (Record, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id := range s.uploads {
		rec := s.uploads[id]
		if rec.Namespace == namespace && rec.Visibility == vis && rec.SHA256 == digest && rec.Status == contract.UploadPending && rec.ExpiresAt.After(now) {
			return rec, true, nil
		}
	}
	return Record{}, false, nil
}

func (s *memUploadStore) CreatePendingUpload(_ context.Context, rec *Record) (Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.uploads[rec.ID] = *rec
	return *rec, nil
}

func (s *memUploadStore) CompleteInstantUpload(_ context.Context, rec *Record, res *contract.Resource) (contract.Resource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.uploads[rec.ID] = *rec
	s.resources[res.ID] = *res
	return *res, nil
}

func (s *memUploadStore) CompleteUploadAtomically(_ context.Context, uploadID string, meta json.RawMessage, res *contract.Resource) (contract.Resource, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec := s.uploads[uploadID]
	if rec.Status == contract.UploadAborted {
		return contract.Resource{}, contract.ErrUploadAborted
	}
	rec.Status = contract.UploadCompleted
	rec.Meta = meta
	s.uploads[uploadID] = rec
	s.resources[res.ID] = *res
	return *res, nil
}

func (s *memUploadStore) MarkUploadAborted(_ context.Context, uploadID string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.uploads[uploadID]
	if !ok || rec.Status != contract.UploadPending {
		return false, nil
	}
	rec.Status = contract.UploadAborted
	s.uploads[uploadID] = rec
	return true, nil
}

type fakeBlob struct {
	mu           sync.Mutex
	objects      map[string]ObjectMeta
	multipart    map[string][]PartInfo
	completedRef []string
	abortedRef   []string
	nextRef      int
	now          time.Time
}

func newFakeBlob(now time.Time) *fakeBlob {
	return &fakeBlob{
		objects:   make(map[string]ObjectMeta),
		multipart: make(map[string][]PartInfo),
		now:       now,
	}
}

func (b *fakeBlob) Put(_ context.Context, vis contract.Visibility, key, contentType string, size int64, _ io.Reader) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.objects[string(vis)+":"+key] = ObjectMeta{Size: size, ContentType: contentType}
	return nil
}

func (b *fakeBlob) PresignGet(_ context.Context, key, filename string, ttl time.Duration) (contract.PresignedRequest, error) {
	return contract.PresignedRequest{
		URL:       "https://private.cos.local/" + key + "?filename=" + filename,
		ExpiresAt: b.now.Add(ttl),
	}, nil
}

func (b *fakeBlob) PublicURL(key string) string {
	return "https://public.cos.local/" + key
}

func (b *fakeBlob) PresignPut(_ context.Context, vis contract.Visibility, key, contentType string, size int64, ttl time.Duration) (contract.PresignedRequest, error) {
	return contract.PresignedRequest{
		URL:       fmt.Sprintf("https://%s.cos.local/%s", vis, key),
		Headers:   map[string]string{"Content-Type": contentType, "Content-Length": strconv.FormatInt(size, 10)},
		ExpiresAt: b.now.Add(ttl),
	}, nil
}

func (b *fakeBlob) InitiateMultipart(_ context.Context, _ contract.Visibility, _, _ string) (string, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.nextRef++
	ref := fmt.Sprintf("cos-mp-%d", b.nextRef)
	b.multipart[ref] = nil
	return ref, nil
}

func (b *fakeBlob) PresignUploadPart(_ context.Context, vis contract.Visibility, key, uploadRef string, partNumber int32, size int64, ttl time.Duration) (contract.PresignedRequest, error) {
	return contract.PresignedRequest{
		URL:       fmt.Sprintf("https://%s.cos.local/%s?uploadId=%s&partNumber=%d", vis, key, uploadRef, partNumber),
		Headers:   map[string]string{"Content-Length": strconv.FormatInt(size, 10)},
		ExpiresAt: b.now.Add(ttl),
	}, nil
}

func (b *fakeBlob) ListParts(_ context.Context, _ contract.Visibility, _, uploadRef string) ([]PartInfo, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	parts, ok := b.multipart[uploadRef]
	if !ok {
		return nil, ErrObjectNotFound
	}
	return append([]PartInfo(nil), parts...), nil
}

func (b *fakeBlob) CompleteMultipart(_ context.Context, vis contract.Visibility, key, uploadRef string, parts []PartInfo) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	if _, ok := b.multipart[uploadRef]; !ok {
		return ErrObjectNotFound
	}
	var total int64
	for _, p := range parts {
		total += p.Size
	}
	b.completedRef = append(b.completedRef, uploadRef)
	b.objects[string(vis)+":"+key] = ObjectMeta{Size: total}
	delete(b.multipart, uploadRef)
	return nil
}

func (b *fakeBlob) AbortMultipart(_ context.Context, _ contract.Visibility, _, uploadRef string) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.abortedRef = append(b.abortedRef, uploadRef)
	delete(b.multipart, uploadRef)
	return nil
}

func (b *fakeBlob) Head(_ context.Context, vis contract.Visibility, key string) (ObjectMeta, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	meta, ok := b.objects[string(vis)+":"+key]
	if !ok {
		return ObjectMeta{}, ErrObjectNotFound
	}
	return meta, nil
}

type testClock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *testClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *testClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

type seqID struct {
	mu   sync.Mutex
	next int
}

func (g *seqID) NewID() (string, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.next++
	return fmt.Sprintf("uid-%d", g.next), nil
}

func newTestFixture() (*Manager, *memUploadStore, *fakeBlob, *testClock) {
	clk := &testClock{now: time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)}
	st := newMemUploadStore()
	bl := newFakeBlob(clk.now)
	idg := &seqID{}
	resMgr := bizresource.New(st, bl, idg, clk, bizresource.Config{})
	upMgr := New(st, bl, resMgr, idg, clk, Config{})
	return upMgr, st, bl, clk
}

func TestSingleUploadInstantDedupAndVisibilityIsolation(t *testing.T) {
	t.Parallel()
	mgr, _, bl, _ := newTestFixture()

	created, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace: "workspace",
		Name:      "photo.png",
		MimeType:  "image/png",
		Size:      2048,
		SHA256:    testDigest,
		Meta:      json.RawMessage(`{"width":800,"height":600}`),
	})
	if err != nil {
		t.Fatalf("CreateUpload failed: %v", err)
	}
	if created.Instant || created.Resumed || created.Upload.Multipart || created.Put == nil {
		t.Fatalf("unexpected single create result: %+v", created)
	}

	// Missing in COS -> ErrUploadObjectMissing.
	if _, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{UploadID: created.Upload.ID}); !errors.Is(err, contract.ErrUploadObjectMissing) {
		t.Fatalf("expected ErrUploadObjectMissing, got %v", err)
	}

	// Wrong size in COS -> ErrUploadSizeMismatch.
	key := bizresource.ObjectKey("workspace", testDigest)
	bl.objects["private:"+key] = ObjectMeta{Size: 1024}
	if _, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{UploadID: created.Upload.ID}); !errors.Is(err, contract.ErrUploadSizeMismatch) {
		t.Fatalf("expected ErrUploadSizeMismatch, got %v", err)
	}

	// Correct size -> completes and returns signed private URL.
	bl.objects["private:"+key] = ObjectMeta{Size: 2048}
	finalRes, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{
		UploadID: created.Upload.ID,
		Meta:     json.RawMessage(`{"width":1024,"height":768}`),
	})
	if err != nil {
		t.Fatalf("CompleteUpload failed: %v", err)
	}
	if finalRes.Resource.ID != created.Upload.ResourceID || string(finalRes.Resource.Meta) != `{"width":1024,"height":768}` {
		t.Fatalf("unexpected finalized resource: %+v", finalRes)
	}
	// Idempotent second completion returns the same resource.
	again, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{UploadID: created.Upload.ID})
	if err != nil || again.Resource.ID != finalRes.Resource.ID {
		t.Fatalf("idempotent CompleteUpload failed: (%+v, %v)", again, err)
	}

	// Same namespace + visibility + sha256 triggers instant upload.
	instant, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace: "workspace",
		Name:      "photo-copy.png",
		MimeType:  "image/png",
		Size:      2048,
		SHA256:    testDigest,
	})
	if err != nil {
		t.Fatalf("instant CreateUpload failed: %v", err)
	}
	if !instant.Instant || instant.Resource == nil || instant.Resource.Resource.ID == finalRes.Resource.ID {
		t.Fatalf("expected instant upload with new resource id: %+v", instant)
	}

	// Public visibility with same digest must NOT instant-match private bucket object.
	pubUpload, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace:  "workspace",
		Name:       "photo-public.png",
		MimeType:   "image/png",
		Size:       2048,
		SHA256:     testDigest,
		Visibility: contract.VisibilityPublic,
	})
	if err != nil {
		t.Fatalf("public CreateUpload failed: %v", err)
	}
	if pubUpload.Instant || pubUpload.Put == nil || !strings.Contains(pubUpload.Put.URL, "public.cos.local") {
		t.Fatalf("expected fresh public bucket upload, got %+v", pubUpload)
	}
}

func TestResumableMultipartUploadFlow(t *testing.T) {
	t.Parallel()
	mgr, st, bl, _ := newTestFixture()

	const totalSize int64 = 12 * 1024 * 1024 // 12 MiB -> 3 parts (5, 5, 2 MiB)
	created, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace:  "agent",
		Name:       "recording.mp4",
		MimeType:   "video/mp4",
		Size:       totalSize,
		SHA256:     testDigest,
		Visibility: contract.VisibilityPublic,
	})
	if err != nil {
		t.Fatalf("CreateUpload multipart failed: %v", err)
	}
	if !created.Upload.Multipart || created.Upload.PartSize != DefaultPartSize || created.Upload.TotalParts != 3 {
		t.Fatalf("unexpected multipart metadata: %+v", created.Upload)
	}
	if created.Put != nil {
		t.Fatal("multipart CreateUpload should not return single PUT URL")
	}

	// Sign parts 1 and 2, simulate client uploading part 1 before disconnecting.
	signed, err := mgr.SignUploadParts(t.Context(), contract.SignUploadPartsInput{
		UploadID:    created.Upload.ID,
		PartNumbers: []int32{1, 2, 1}, // duplicate 1 should be deduplicated
	})
	if err != nil {
		t.Fatalf("SignUploadParts failed: %v", err)
	}
	if len(signed) != 2 || signed[0].PartNumber != 1 || signed[0].Size != DefaultPartSize {
		t.Fatalf("unexpected signed parts: %+v", signed)
	}

	rec := st.uploads[created.Upload.ID]
	bl.multipart[*rec.MultipartRef] = []PartInfo{
		{PartNumber: 1, ETag: `"e1"`, Size: DefaultPartSize},
	}

	// Client restarts without upload_id: CreateUpload with same digest resumes automatically.
	resumed, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace:  "agent",
		Name:       "recording.mp4",
		MimeType:   "video/mp4",
		Size:       totalSize,
		SHA256:     testDigest,
		Visibility: contract.VisibilityPublic,
	})
	if err != nil {
		t.Fatalf("resume CreateUpload failed: %v", err)
	}
	if !resumed.Resumed || resumed.Upload.ID != created.Upload.ID {
		t.Fatalf("expected resumed upload %q, got %+v", created.Upload.ID, resumed)
	}

	// GetUpload reports part 1 already persisted in COS.
	progress, err := mgr.GetUpload(t.Context(), resumed.Upload.ID)
	if err != nil {
		t.Fatalf("GetUpload failed: %v", err)
	}
	if len(progress.UploadedParts) != 1 || progress.UploadedParts[0].PartNumber != 1 {
		t.Fatalf("unexpected uploaded parts: %+v", progress.UploadedParts)
	}

	// Completing while missing parts 2 & 3 fails with ErrUploadPartsIncomplete.
	if _, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{UploadID: resumed.Upload.ID}); !errors.Is(err, contract.ErrUploadPartsIncomplete) {
		t.Fatalf("expected ErrUploadPartsIncomplete, got %v", err)
	}

	// Sign missing parts 2 and 3 (part 3 should have 2 MiB size).
	remaining, err := mgr.SignUploadParts(t.Context(), contract.SignUploadPartsInput{
		UploadID:    resumed.Upload.ID,
		PartNumbers: []int32{2, 3},
	})
	if err != nil {
		t.Fatalf("SignUploadParts remaining failed: %v", err)
	}
	if len(remaining) != 2 || remaining[1].Size != 2*1024*1024 {
		t.Fatalf("unexpected final part size: %+v", remaining)
	}

	// Upload parts 2 & 3 (out of order in COS response to test sorting).
	bl.multipart[*rec.MultipartRef] = []PartInfo{
		{PartNumber: 3, ETag: `"e3"`, Size: 2 * 1024 * 1024},
		{PartNumber: 1, ETag: `"e1"`, Size: DefaultPartSize},
		{PartNumber: 2, ETag: `"e2"`, Size: DefaultPartSize},
	}

	finalRes, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{
		UploadID: resumed.Upload.ID,
		Meta:     json.RawMessage(`{"duration_ms":42000}`),
	})
	if err != nil {
		t.Fatalf("CompleteUpload multipart failed: %v", err)
	}
	if len(bl.completedRef) != 1 || finalRes.AccessURLExpiresAt != nil || !strings.HasPrefix(finalRes.AccessURL, "https://public.cos.local/") {
		t.Fatalf("unexpected multipart completion result: completed=%v res=%+v", bl.completedRef, finalRes)
	}
}

func TestAbortAndExpiration(t *testing.T) {
	t.Parallel()
	mgr, _, bl, clk := newTestFixture()

	mp, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace: "workspace",
		Name:      "big.bin",
		MimeType:  "application/octet-stream",
		Size:      10 * 1024 * 1024,
		SHA256:    testDigest,
	})
	if err != nil {
		t.Fatalf("CreateUpload: %v", err)
	}
	if err := mgr.AbortUpload(t.Context(), mp.Upload.ID); err != nil {
		t.Fatalf("AbortUpload: %v", err)
	}
	if len(bl.abortedRef) != 1 {
		t.Fatalf("expected COS AbortMultipart call, got %v", bl.abortedRef)
	}
	if err := mgr.AbortUpload(t.Context(), mp.Upload.ID); err != nil {
		t.Fatalf("idempotent AbortUpload failed: %v", err)
	}
	if _, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{UploadID: mp.Upload.ID}); !errors.Is(err, contract.ErrUploadAborted) {
		t.Fatalf("expected ErrUploadAborted, got %v", err)
	}

	// Single upload expires after SingleTTL.
	single, err := mgr.CreateUpload(t.Context(), &contract.CreateUploadInput{
		Namespace: "workspace",
		Name:      "small.txt",
		MimeType:  "text/plain",
		Size:      100,
		SHA256:    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
	})
	if err != nil {
		t.Fatalf("CreateUpload single: %v", err)
	}
	if _, err := mgr.SignUploadParts(t.Context(), contract.SignUploadPartsInput{UploadID: single.Upload.ID, PartNumbers: []int32{1}}); !errors.Is(err, contract.ErrUploadNotMultipart) {
		t.Fatalf("expected ErrUploadNotMultipart, got %v", err)
	}
	clk.Advance(DefaultSingleTTL + time.Minute)
	if _, err := mgr.CompleteUpload(t.Context(), contract.CompleteUploadInput{UploadID: single.Upload.ID}); !errors.Is(err, contract.ErrUploadExpired) {
		t.Fatalf("expected ErrUploadExpired, got %v", err)
	}
}

func TestComputePartSizeScalesWithinCOSLimit(t *testing.T) {
	t.Parallel()
	// 100 GiB with 5 MiB default exceeds 10,000 parts; must scale up to >= 11 MiB.
	partSize, err := computePartSize(100*1024*1024*1024, 0, DefaultPartSize)
	if err != nil {
		t.Fatalf("computePartSize failed: %v", err)
	}
	if total := totalPartCount(100*1024*1024*1024, partSize); int64(total) > MaxPartCount {
		t.Fatalf("totalParts=%d exceeds MaxPartCount=%d (partSize=%d)", total, MaxPartCount, partSize)
	}
}
