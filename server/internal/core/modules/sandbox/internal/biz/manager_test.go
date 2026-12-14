package biz

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

type memStore struct {
	mu   sync.Mutex
	rows map[string]Record
}

func newMemStore() *memStore { return &memStore{rows: make(map[string]Record)} }

func (s *memStore) Insert(_ context.Context, rec *Record) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.rows[rec.Sandbox.ID] = *rec
	return nil
}

func (s *memStore) Get(_ context.Context, id string) (Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[id]
	if !ok {
		return Record{}, ErrRecordNotFound
	}
	return rec, nil
}

func (s *memStore) ListByWorkspace(_ context.Context, ws string) ([]Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []Record
	for id := range s.rows {
		r := s.rows[id]
		if r.Sandbox.WorkspaceID == ws {
			out = append(out, r)
		}
	}
	return out, nil
}

func (s *memStore) UpdateRegistration(_ context.Context, id, version string, updatedAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec := s.rows[id]
	rec.Sandbox.Version = version
	rec.Sandbox.UpdatedAt = updatedAt
	s.rows[id] = rec
	return nil
}

func (s *memStore) UpdateStatus(_ context.Context, id, status string, idle bool, reason string, updatedAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec := s.rows[id]
	rec.Sandbox.Status = status
	rec.Sandbox.Idle = idle
	rec.Sandbox.Reason = reason
	rec.Sandbox.UpdatedAt = updatedAt
	s.rows[id] = rec
	return nil
}

func (s *memStore) UpdateEndpointAndStatus(_ context.Context, id, endpointURL, status string, updatedAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec := s.rows[id]
	rec.Sandbox.EndpointURL = endpointURL
	rec.Sandbox.Status = status
	rec.Sandbox.UpdatedAt = updatedAt
	s.rows[id] = rec
	return nil
}

func (s *memStore) UpdateInstanceIfNewer(_ context.Context, id, instanceID string, startedAt, updatedAt time.Time) (Record, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[id]
	if !ok {
		return Record{}, false, ErrRecordNotFound
	}
	if rec.Sandbox.InstanceStartedAt != nil && !startedAt.After(*rec.Sandbox.InstanceStartedAt) {
		return rec, false, nil
	}
	ts := startedAt
	rec.Sandbox.InstanceID = instanceID
	rec.Sandbox.InstanceStartedAt = &ts
	rec.Sandbox.UpdatedAt = updatedAt
	s.rows[id] = rec
	return rec, true, nil
}

func (s *memStore) MarkDeleted(_ context.Context, id string, updatedAt time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec := s.rows[id]
	rec.Sandbox.Status = contract.StatusDeleted
	rec.Sandbox.UpdatedAt = updatedAt
	s.rows[id] = rec
	return nil
}

type stubVendor struct {
	lastEnv map[string]string
}

func (v *stubVendor) Name() string { return contract.VendorAgent37 }
func (v *stubVendor) CreateInstance(_ context.Context, req *VendorCreateRequest) (VendorInstance, error) {
	v.lastEnv = req.Env
	return VendorInstance{
		VendorInstanceID: "a37-1",
		EndpointURL:      "https://a37-1.agent37.app",
		Status:           contract.StatusStarting,
	}, nil
}

func (v *stubVendor) StartInstance(_ context.Context, id string) (VendorInstance, error) {
	return VendorInstance{VendorInstanceID: id, EndpointURL: "https://a37-1.agent37.app", Status: contract.StatusStarting}, nil
}
func (v *stubVendor) DeleteInstance(_ context.Context, _ string) error { return nil }

type stubSigner struct{}

func (stubSigner) SignSandboxToken(_, id string, _ time.Time) (string, error) {
	return "tok-" + id, nil
}

type fixedID string

func (f fixedID) NewID() (string, error) { return string(f), nil }

type fixedClock struct{ t time.Time }

func (c fixedClock) Now() time.Time { return c.t }

func TestCreateAndMonotonicInstanceSwitch(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	st := newMemStore()
	vendor := &stubVendor{}
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)

	mgr := NewManager(st, vendor, nil, NewKeySealer("master-secret"), stubSigner{}, fixedID("sb-1"), fixedClock{t: now}, ManagerConfig{
		ServerPublicURL: "https://api.batonai.dev",
	})

	sb, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if sb.ID != "sb-1" || sb.EndpointURL != "https://a37-1.agent37.app" {
		t.Fatalf("unexpected sandbox: %+v", sb)
	}
	if vendor.lastEnv["BATONAI_SERVER_URL"] != "https://api.batonai.dev" || vendor.lastEnv["BATONAI_SANDBOX_CONTROL_KEY"] == "" {
		t.Fatalf("missing injected env: %+v", vendor.lastEnv)
	}

	// Wrong workspace must be denied.
	if _, err := mgr.Get(ctx, "ws-other", "sb-1"); !errors.Is(err, contract.ErrPermissionDenied) {
		t.Fatalf("Get wrong workspace err = %v, want ErrPermissionDenied", err)
	}

	// Monotonic executor instance transitions (C19).
	r1, err := mgr.RecordInstance(ctx, "sb-1", contract.ExecutorInstance{InstanceID: "inst-1", StartedAt: now})
	if err != nil || !r1.Advanced {
		t.Fatalf("first instance should advance: %+v err=%v", r1, err)
	}
	rOld, err := mgr.RecordInstance(ctx, "sb-1", contract.ExecutorInstance{InstanceID: "inst-0", StartedAt: now.Add(-time.Minute)})
	if err != nil || rOld.Advanced || rOld.Sandbox.InstanceID != "inst-1" {
		t.Fatalf("older instance must be ignored: %+v err=%v", rOld, err)
	}
	r2, err := mgr.RecordInstance(ctx, "sb-1", contract.ExecutorInstance{InstanceID: "inst-2", StartedAt: now.Add(time.Minute)})
	if err != nil || !r2.Advanced || r2.Sandbox.InstanceID != "inst-2" {
		t.Fatalf("newer instance should advance: %+v err=%v", r2, err)
	}
}
