package biz

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

type memStore struct {
	mu        sync.Mutex
	rows      map[string]Record
	diskLost  []contract.DiskLostEvent
	insertErr error
}

func newMemStore() *memStore { return &memStore{rows: make(map[string]Record)} }

func (s *memStore) Insert(_ context.Context, rec *Record) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.insertErr != nil {
		return s.insertErr
	}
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

func (s *memStore) UpdateRegistration(_ context.Context, id, version, diskID, state string, at time.Time) (bool, error) {
	replaced := false
	if err := s.update(id, func(r *Record) {
		if diskID == "" {
			diskID = r.DiskID
		}
		replaced = r.DiskID != "" && diskID != r.DiskID
		r.Sandbox.Version, r.Sandbox.State, r.Sandbox.ReportedAt, r.DiskID = version, state, &at, diskID
	}); err != nil {
		return false, err
	}
	if replaced {
		s.recordDiskLost(id, contract.DiskLostReasonDiskReplaced, at)
	}
	return replaced, nil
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

func (s *memStore) ReplaceVendorInstance(_ context.Context, id string, inst VendorInstance, key, state string, at time.Time) error {
	if err := s.update(id, func(r *Record) {
		r.Sandbox.VendorInstanceID, r.Sandbox.EndpointURL, r.ControlKey, r.Sandbox.State = inst.VendorInstanceID, inst.EndpointURL, key, state
		r.Sandbox.InstanceID, r.Sandbox.InstanceStartedAt, r.DiskID = "", nil, ""
	}); err != nil {
		return err
	}
	s.recordDiskLost(id, contract.DiskLostReasonInstanceReplaced, at)
	return nil
}

func (s *memStore) MarkDeleted(_ context.Context, id string, at time.Time) error {
	if err := s.update(id, func(r *Record) { r.Sandbox.State = contract.StateDeleted }); err != nil {
		return err
	}
	s.recordDiskLost(id, contract.DiskLostReasonDeleted, at)
	return nil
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

func (s *memStore) recordDiskLost(id, reason string, at time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.diskLost = append(s.diskLost, contract.DiskLostEvent{SandboxID: id, Reason: reason, At: at})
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
	lastEnv          map[string]string
	lastTemplate     string
	lastInstanceType string
	lastMountPath    string
	started          int
	created          int
	deleted          []string
	deleteCtxErr     error
	startErr         error
}

func (v *stubVendor) Name() string { return contract.VendorAgent37 }
func (v *stubVendor) CreateInstance(_ context.Context, req *VendorCreateRequest) (VendorInstance, error) {
	v.lastEnv = req.Env
	v.lastTemplate = req.Template
	v.lastInstanceType = req.InstanceType
	v.lastMountPath = req.MountPath
	v.created++
	if v.created > 1 {
		return VendorInstance{VendorInstanceID: "a37-2", EndpointURL: "https://a37-2.agent37.app"}, nil
	}
	return VendorInstance{VendorInstanceID: "a37-1", EndpointURL: "https://a37-1.agent37.app"}, nil
}

func (v *stubVendor) StartInstance(_ context.Context, id string) (VendorInstance, error) {
	v.started++
	if v.startErr != nil {
		return VendorInstance{}, v.startErr
	}
	return VendorInstance{VendorInstanceID: id, EndpointURL: "https://a37-1b.agent37.app"}, nil
}

func (v *stubVendor) DeleteInstance(ctx context.Context, id string) error {
	v.deleteCtxErr = ctx.Err()
	v.deleted = append(v.deleted, id)
	return nil
}

type stubSigner struct{}

func (stubSigner) SignSandboxToken(_, id string) (string, error) {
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
	mgr, st, _, _ := newTestManager(t)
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
	if len(st.diskLost) != 1 || st.diskLost[0].Reason != contract.DiskLostReasonDeleted {
		t.Fatalf("disk lost events = %+v, want one deleted", st.diskLost)
	}
}

func TestEnsureAwakeReplacesMissingVendorInstance(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mgr, st, vendor, now := newTestManager(t)
	if _, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"}); err != nil {
		t.Fatalf("Create: %v", err)
	}
	if _, _, err := st.UpdateInstanceIfNewer(ctx, "sb-1", "inst-old", now, now); err != nil {
		t.Fatalf("seed instance: %v", err)
	}
	if err := st.UpdateState(ctx, "sb-1", contract.StatePaused, now); err != nil {
		t.Fatalf("pause: %v", err)
	}
	oldKey := st.rows["sb-1"].ControlKey
	vendor.startErr = fmt.Errorf("agent37 start instance a37-1: %w", ErrVendorInstanceNotFound)

	sb, err := mgr.EnsureAwake(ctx, "sb-1")
	if err != nil {
		t.Fatalf("EnsureAwake: %v", err)
	}
	if sb.VendorInstanceID != "a37-2" || sb.State != contract.StateProvisioning || sb.InstanceID != "" {
		t.Fatalf("EnsureAwake = %+v, want new vendor instance a37-2 provisioning without executor instance", sb)
	}
	rec := st.rows["sb-1"]
	if rec.Sandbox.VendorInstanceID != "a37-2" || rec.ControlKey == oldKey || rec.Sandbox.InstanceStartedAt != nil {
		t.Fatalf("stored record = %+v, want swapped instance and control key", rec)
	}
	if len(st.diskLost) != 1 || st.diskLost[0].Reason != contract.DiskLostReasonInstanceReplaced || !st.diskLost[0].At.Equal(now) {
		t.Fatalf("disk lost events = %+v, want one instance_replaced at now", st.diskLost)
	}
}

func TestRegisterDetectsReplacedDisk(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mgr, st, _, now := newTestManager(t)
	if _, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"}); err != nil {
		t.Fatalf("Create: %v", err)
	}
	reg := func(disk string) contract.RegisterResult {
		t.Helper()
		res, err := mgr.Register(ctx, &contract.RegisterInput{SandboxID: "sb-1", Kind: contract.KindAgent, Protocol: contract.ProtocolVersion, DiskID: disk})
		if err != nil {
			t.Fatalf("Register(%q): %v", disk, err)
		}
		return res
	}
	if res := reg("disk-a"); res.DiskReplacedAt != nil {
		t.Fatalf("first disk reported as replaced: %+v", res)
	}
	if res := reg("disk-a"); res.DiskReplacedAt != nil {
		t.Fatalf("same disk reported as replaced: %+v", res)
	}
	if res := reg(""); res.DiskReplacedAt != nil || st.rows["sb-1"].DiskID != "disk-a" {
		t.Fatalf("empty disk_id must keep the recorded disk: %+v %q", res, st.rows["sb-1"].DiskID)
	}
	res := reg("disk-b")
	if res.DiskReplacedAt == nil || !res.DiskReplacedAt.Equal(now) {
		t.Fatalf("new disk not reported: %+v", res)
	}
	if len(st.diskLost) != 1 || st.diskLost[0].Reason != contract.DiskLostReasonDiskReplaced {
		t.Fatalf("disk lost events = %+v, want one disk_replaced", st.diskLost)
	}
}

func TestMultiTemplateCatalogValidationAndReplacement(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	st := newMemStore()
	vendor := &stubVendor{}
	now := time.Date(2026, 12, 15, 8, 0, 0, 0, time.UTC)
	mgr := NewManager(st, vendor, nil, stubSigner{}, fixedID("sb-go"), fixedClock{t: now}, ManagerConfig{
		ServerPublicURL: "https://api.batonai.dev",
		Templates: []contract.Template{
			{
				ID:                 "agent",
				DisplayName:        "Agent (Base)",
				Kind:               contract.KindAgent,
				Vendor:             contract.VendorAgent37,
				VendorTemplateName: "batonai-agent",
				DefaultPort:        8080,
				InstanceType:       "default",
				IsDefault:          true,
				Tags:               []string{"node"},
			},
			{
				ID:                 "agent-go",
				DisplayName:        "Agent (Go)",
				Kind:               contract.KindAgent,
				Vendor:             contract.VendorAgent37,
				VendorTemplateName: "batonai-agent-go",
				DefaultPort:        8080,
				InstanceType:       "vm",
				IsDefault:          false,
				Tags:               []string{"go", "node"},
			},
		},
	})

	list, err := mgr.ListTemplates(ctx, "")
	if err != nil || len(list) != 2 || list[0].ID != "agent" || list[1].ID != "agent-go" {
		t.Fatalf("ListTemplates = %+v err=%v", list, err)
	}
	if _, err := mgr.ListTemplates(ctx, "unknown-kind"); !errors.Is(err, contract.ErrUnsupportedKind) {
		t.Fatalf("ListTemplates invalid kind err = %v, want ErrUnsupportedKind", err)
	}

	if _, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1", Template: "nonexistent"}); !errors.Is(err, contract.ErrUnknownTemplate) {
		t.Fatalf("Create unknown template err = %v, want ErrUnknownTemplate", err)
	}

	sb, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1", Template: "agent-go"})
	if err != nil {
		t.Fatalf("Create(agent-go): %v", err)
	}
	if sb.Template != "agent-go" || vendor.lastTemplate != "batonai-agent-go" || vendor.lastInstanceType != "vm" || vendor.lastMountPath != "/home/node" {
		t.Fatalf("unexpected template resolution: sb=%+v vendor=(%q,%q)", sb, vendor.lastTemplate, vendor.lastInstanceType)
	}

	// Replacing a lost vendor instance must reuse the sandbox's recorded template.
	if err := st.UpdateState(ctx, "sb-go", contract.StatePaused, now); err != nil {
		t.Fatalf("pause: %v", err)
	}
	vendor.lastTemplate = ""
	vendor.lastInstanceType = ""
	vendor.startErr = fmt.Errorf("gone: %w", ErrVendorInstanceNotFound)
	if _, err := mgr.EnsureAwake(ctx, "sb-go"); err != nil {
		t.Fatalf("EnsureAwake: %v", err)
	}
	if vendor.lastTemplate != "batonai-agent-go" || vendor.lastInstanceType != "vm" {
		t.Fatalf("replacement did not preserve template: got (%q, %q)", vendor.lastTemplate, vendor.lastInstanceType)
	}
}

func TestCreateCleansUpOrphanVendorInstanceWhenPersistFails(t *testing.T) {
	t.Parallel()
	st := newMemStore()
	st.insertErr = context.DeadlineExceeded
	vendor := &stubVendor{}
	now := time.Date(2026, 12, 15, 12, 0, 0, 0, time.UTC)
	mgr := NewManager(st, vendor, nil, stubSigner{}, fixedID("sb-orphan"), fixedClock{t: now}, ManagerConfig{
		ServerPublicURL: "https://api.example.com",
	})

	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := mgr.Create(ctx, &contract.CreateInput{WorkspaceID: "ws-1", UserID: "u-1"})
	if err == nil {
		t.Fatal("expected Create error when Insert fails")
	}
	if len(vendor.deleted) != 1 || vendor.deleted[0] != "a37-1" {
		t.Fatalf("expected orphan vendor instance a37-1 to be deleted, got %v", vendor.deleted)
	}
	if vendor.deleteCtxErr != nil {
		t.Fatalf("cleanup DeleteInstance should use uncanceled context, got err=%v", vendor.deleteCtxErr)
	}
}
