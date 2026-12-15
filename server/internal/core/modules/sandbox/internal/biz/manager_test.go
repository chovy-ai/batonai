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
	return s.list(func(r *Record) bool { return r.Sandbox.WorkspaceID == ws }), nil
}

func (s *memStore) ListByUser(_ context.Context, userID string) ([]Record, error) {
	return s.list(func(r *Record) bool { return r.Sandbox.UserID == userID }), nil
}

func (s *memStore) UpdateRegistration(_ context.Context, id, version, state string, at time.Time) error {
	return s.update(id, func(r *Record) {
		r.Sandbox.Version, r.Sandbox.State, r.Sandbox.ReportedAt = version, state, &at
	})
}

func (s *memStore) UpdateStatus(_ context.Context, id, status string, idle bool, reason string, at time.Time) error {
	return s.update(id, func(r *Record) {
		r.Sandbox.Status, r.Sandbox.Idle, r.Sandbox.Reason, r.Sandbox.ReportedAt = status, idle, reason, &at
	})
}

func (s *memStore) UpdateEndpointAndState(_ context.Context, id, endpoint, state string, _ time.Time) error {
	return s.update(id, func(r *Record) { r.Sandbox.EndpointURL, r.Sandbox.State = endpoint, state })
}

func (s *memStore) UpdateState(_ context.Context, id, state string, _ time.Time) error {
	return s.update(id, func(r *Record) { r.Sandbox.State = state })
}

func (s *memStore) UpdateInstanceIfNewer(_ context.Context, id, instanceID string, startedAt, _ time.Time) (Record, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[id]
	if !ok {
		return Record{}, false, ErrRecordNotFound
	}
	if rec.Sandbox.InstanceStartedAt != nil && !rec.Sandbox.InstanceStartedAt.Before(startedAt) {
		return rec, false, nil
	}
	ts := startedAt
	rec.Sandbox.InstanceID, rec.Sandbox.InstanceStartedAt = instanceID, &ts
	s.rows[id] = rec
	return rec, true, nil
}

func (s *memStore) list(match func(*Record) bool) []Record {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []Record
	for id := range s.rows {
		rec := s.rows[id]
		if match(&rec) {
			out = append(out, rec)
		}
	}
	return out
}

func (s *memStore) update(id string, fn func(*Record)) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.rows[id]
	if !ok {
		return ErrRecordNotFound
	}
	fn(&rec)
	s.rows[id] = rec
	return nil
}

type stubVendor struct {
	lastEnv map[string]string
	started int
}

func (v *stubVendor) Name() string { return contract.VendorAgent37 }
func (v *stubVendor) CreateInstance(_ context.Context, req *VendorCreateRequest) (VendorInstance, error) {
	v.lastEnv = req.Env
	return VendorInstance{VendorInstanceID: "a37-1", EndpointURL: "https://a37-1.agent37.app"}, nil
}

func (v *stubVendor) StartInstance(_ context.Context, id string) (VendorInstance, error) {
	v.started++
	return VendorInstance{VendorInstanceID: id, EndpointURL: "https://a37-1b.agent37.app"}, nil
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

func newTestManager(t *testing.T) (*Manager, *memStore, *stubVendor, time.Time) {
	t.Helper()
	st := newMemStore()
	vendor := &stubVendor{}
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)
	mgr := NewManager(st, vendor, nil, stubSigner{}, fixedID("sb-1"), fixedClock{t: now}, ManagerConfig{
		ServerPublicURL: "https://api.batonai.dev",
	})
	return mgr, st, vendor, now
}

func TestCreateAndMonotonicInstanceSwitch(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mgr, st, vendor, now := newTestManager(t)

	sb, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if sb.ID != "sb-1" || sb.EndpointURL != "https://a37-1.agent37.app" || sb.State != contract.StateProvisioning {
		t.Fatalf("unexpected sandbox: %+v", sb)
	}
	key := vendor.lastEnv["BATONAI_SANDBOX_CONTROL_KEY"]
	if vendor.lastEnv["BATONAI_SERVER_URL"] != "https://api.batonai.dev" || key == "" || vendor.lastEnv["BATONAI_SANDBOX_TOKEN"] != "tok-sb-1" {
		t.Fatalf("missing injected env: %+v", vendor.lastEnv)
	}
	if rec, err := st.Get(ctx, "sb-1"); err != nil || rec.ControlKey != key {
		t.Fatalf("stored control key %q, injected %q", rec.ControlKey, key)
	}

	if _, err := mgr.Get(ctx, "ws-other", "sb-1"); !errors.Is(err, contract.ErrPermissionDenied) {
		t.Fatalf("Get wrong workspace err = %v, want ErrPermissionDenied", err)
	}

	r1, err := mgr.RecordInstance(ctx, "sb-1", contract.ExecutorInstance{InstanceID: "inst-1", StartedAt: now})
	if err != nil || !r1.Advanced {
		t.Fatalf("first instance should advance: %+v err=%v", r1, err)
	}
	rOld, err := mgr.RecordInstance(ctx, "sb-1", contract.ExecutorInstance{InstanceID: "inst-0", StartedAt: now.Add(-time.Minute)})
	if err != nil || rOld.Advanced || rOld.Sandbox.InstanceID != "inst-1" {
		t.Fatalf("older instance must be ignored: %+v err=%v", rOld, err)
	}
}

func TestStateAndReportedStatusAreSeparate(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mgr, st, vendor, _ := newTestManager(t)
	if _, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"}); err != nil {
		t.Fatalf("Create: %v", err)
	}
	if _, err := mgr.Register(ctx, &contract.RegisterInput{SandboxID: "sb-1", Kind: contract.KindAgent, Version: "v1", Protocol: contract.ProtocolVersion}); err != nil {
		t.Fatalf("Register: %v", err)
	}
	if err := mgr.RecordStatus(ctx, &contract.RecordStatusInput{SandboxID: "sb-1", Status: contract.StatusRunning, Idle: true}); err != nil {
		t.Fatalf("RecordStatus: %v", err)
	}
	if err := st.UpdateState(ctx, "sb-1", contract.StatePaused, time.Time{}); err != nil {
		t.Fatalf("pause: %v", err)
	}
	// A late status report must not touch the server-decided state.
	if err := mgr.RecordStatus(ctx, &contract.RecordStatusInput{SandboxID: "sb-1", Status: contract.StatusRunning}); err != nil {
		t.Fatalf("RecordStatus: %v", err)
	}
	rec, err := st.Get(ctx, "sb-1")
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if rec.Sandbox.State != contract.StatePaused || rec.Sandbox.Status != contract.StatusRunning || rec.Sandbox.Version != "v1" {
		t.Fatalf("state/status mixed up: %+v", rec.Sandbox)
	}

	woken, err := mgr.EnsureAwake(ctx, "sb-1")
	if err != nil || woken.State != contract.StateRunning || woken.EndpointURL != "https://a37-1b.agent37.app" || vendor.started != 1 {
		t.Fatalf("EnsureAwake = %+v, started=%d, err=%v", woken, vendor.started, err)
	}
	if _, err := mgr.EnsureAwake(ctx, "sb-1"); err != nil || vendor.started != 1 {
		t.Fatalf("running sandbox must not be restarted: started=%d err=%v", vendor.started, err)
	}
}

func TestPickForUserSkipsDeleted(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mgr, _, _, _ := newTestManager(t)
	if _, err := mgr.PickForUser(ctx, "ws-1", "u-1"); !errors.Is(err, contract.ErrNotFound) {
		t.Fatalf("PickForUser with no sandbox err = %v, want ErrNotFound", err)
	}
	if _, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"}); err != nil {
		t.Fatalf("Create: %v", err)
	}
	sb, err := mgr.PickForUser(ctx, "ws-1", "u-1")
	if err != nil || sb.ID != "sb-1" {
		t.Fatalf("PickForUser = %+v err=%v", sb, err)
	}
	if err := mgr.Delete(ctx, "ws-1", "sb-1"); err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if _, err := mgr.PickForUser(ctx, "ws-1", "u-1"); !errors.Is(err, contract.ErrNotFound) {
		t.Fatalf("PickForUser after delete err = %v, want ErrNotFound", err)
	}
}
