package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

// testStore is a real SQLite store with the daemon's transaction semantics: nested InTx joins,
// AfterCommit runs after the outermost commit, and InWriteTx observes the open write.
type testStore struct {
	write *sql.DB
	read  *sql.DB
}

type (
	testTxKey   struct{}
	testReadKey struct{}
)

func (testTxKey) IsStoreTxKey()   {}
func (testReadKey) IsStoreTxKey() {}

type testTx struct {
	tx     *sql.Tx
	after  []func()
	closed atomic.Bool
}

func (w *testTx) ActiveWriteTx() bool { return !w.closed.Load() }

func openTestStore(t *testing.T) *testStore {
	t.Helper()
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), store.Filename)
	write, err := sqlite.Open(ctx, path, false)
	if err != nil {
		t.Fatal(err)
	}
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	if err := migrate.Apply(ctx, write, 0, files); err != nil {
		t.Fatal(err)
	}
	read, err := sqlite.Open(ctx, path, true)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := errors.Join(read.Close(), write.Close()); err != nil {
			t.Error(err)
		}
	})
	return &testStore{write: write, read: read}
}

func (s *testStore) DB(ctx context.Context) store.DBTX {
	if tx, ok := s.active(ctx); ok {
		return tx.tx
	}
	if tx, ok := ctx.Value(testReadKey{}).(*sql.Tx); ok && tx != nil {
		return tx
	}
	return s.read
}

func (s *testStore) InTx(ctx context.Context, fn func(context.Context) error) (err error) {
	if _, ok := s.active(ctx); ok {
		return fn(ctx)
	}
	tx, err := s.write.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin test transaction: %w", err)
	}
	state := &testTx{tx: tx}
	defer func() {
		state.closed.Store(true)
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, rollback)
		}
	}()
	if err := fn(store.WithWriteTxMarker(context.WithValue(ctx, testTxKey{}, state), state)); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit test transaction: %w", err)
	}
	state.closed.Store(true)
	for _, after := range state.after {
		after()
	}
	return nil
}

func (s *testStore) InReadTx(ctx context.Context, fn func(context.Context) error) (err error) {
	if s.DB(ctx) != s.read {
		return fn(ctx)
	}
	tx, err := s.read.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return fmt.Errorf("begin test read: %w", err)
	}
	defer func() {
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, rollback)
		}
	}()
	return fn(context.WithValue(ctx, testReadKey{}, tx))
}

func (s *testStore) AfterCommit(ctx context.Context, fn func()) {
	if tx, ok := s.active(ctx); ok {
		tx.after = append(tx.after, fn)
		return
	}
	fn()
}

func (s *testStore) active(ctx context.Context) (*testTx, bool) {
	tx, ok := ctx.Value(testTxKey{}).(*testTx)
	return tx, ok && tx != nil && !tx.closed.Load()
}

type call struct {
	handle string
	in     agentrun.Input
	inTx   bool
}

// fakeAgents records provider calls and lets a test drive the sinks given at Start.
type fakeAgents struct {
	mu         sync.Mutex
	opened     int
	sinks      map[string]agentrun.Sink
	specs      []agentrun.Spec
	sends      []call
	steers     []call
	responds   []agentrun.Response
	interrupts []string
	closed     []string
	models     []agentrun.Model
	sendErr    error
	steerErr   error
	interrupt  func(handle string) error
	onSteer    func()
	title      string
	titleErr   error
	titles     int
	usage      agentrun.AccountUsage
	usageErr   error
	scopes     []agentrun.UsageScope
	modes      []call
}

var _ agentrun.Service = (*fakeAgents)(nil)

func (f *fakeAgents) Models(context.Context, agentrun.Provider) ([]agentrun.Model, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.models, nil
}

func (f *fakeAgents) Probe(context.Context, agentrun.Provider) (agentrun.Runtime, error) {
	return agentrun.Runtime{Available: true}, nil
}

func (f *fakeAgents) RuntimeSkills(context.Context, agentrun.Provider) ([]agentrun.RuntimeSkill, error) {
	return nil, nil
}

func (f *fakeAgents) RuntimeMCPServers(context.Context, agentrun.Provider) ([]agentrun.RuntimeMCPServer, error) {
	return nil, nil
}

func (f *fakeAgents) ValidateLaunch(agentrun.Provider, *agentrun.Launch) error { return nil }

func (f *fakeAgents) ReadUsage(_ context.Context, _ agentrun.Provider, scope agentrun.UsageScope, _ bool) (agentrun.AccountUsage, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.scopes = append(f.scopes, scope)
	return f.usage, f.usageErr
}

func (f *fakeAgents) GenerateTitle(context.Context, agentrun.Provider, string, string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.titles++
	return f.title, f.titleErr
}

func (f *fakeAgents) Start(ctx context.Context, spec *agentrun.Spec, sink agentrun.Sink) (string, error) {
	if store.InWriteTx(ctx) {
		return "", store.ErrInWriteTx
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.opened++
	handle := fmt.Sprintf("handle-%d", f.opened)
	if f.sinks == nil {
		f.sinks = map[string]agentrun.Sink{}
	}
	f.sinks[handle] = sink
	f.specs = append(f.specs, *spec)
	return handle, nil
}

func (f *fakeAgents) Send(ctx context.Context, handle string, in *agentrun.Input) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sends = append(f.sends, call{handle: handle, in: *in, inTx: store.InWriteTx(ctx)})
	err := f.sendErr
	f.sendErr = nil
	return err
}

func (f *fakeAgents) Steer(ctx context.Context, handle string, in *agentrun.Input) error {
	f.mu.Lock()
	hook, err := f.onSteer, f.steerErr
	f.steers = append(f.steers, call{handle: handle, in: *in, inTx: store.InWriteTx(ctx)})
	f.mu.Unlock()
	if hook != nil {
		hook()
	}
	return err
}

func (f *fakeAgents) Respond(_ context.Context, _, _ string, r agentrun.Response) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.responds = append(f.responds, r)
	return nil
}

func (f *fakeAgents) SetPermissionMode(ctx context.Context, handle string, mode agentrun.PermissionMode) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.modes = append(f.modes, call{handle: handle, in: agentrun.Input{Text: string(mode)}, inTx: store.InWriteTx(ctx)})
	return nil
}

func (f *fakeAgents) Interrupt(_ context.Context, handle string) error {
	f.mu.Lock()
	f.interrupts = append(f.interrupts, handle)
	hook := f.interrupt
	f.mu.Unlock()
	if hook != nil {
		return hook(handle)
	}
	return nil
}

func (f *fakeAgents) StopBackgroundTasks(context.Context, string, []string) error { return nil }

func (f *fakeAgents) Close(_ context.Context, handle string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.closed = append(f.closed, handle)
	return nil
}

func (f *fakeAgents) sink(handle string) agentrun.Sink {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.sinks[handle]
}

func (f *fakeAgents) lastSend() call {
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.sends) == 0 {
		return call{}
	}
	return f.sends[len(f.sends)-1]
}

func (f *fakeAgents) sendCount() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.sends)
}

// fakeFiles is an in-memory filestore that records retains, releases and whether Put ran in a
// write.
type fakeFiles struct {
	mu       sync.Mutex
	files    map[string]filestore.File
	retained map[string]bool
	released []string
	putInTx  []bool
}

var _ filestore.Service = (*fakeFiles)(nil)

func (f *fakeFiles) Put(ctx context.Context, in filestore.PutInput) (filestore.File, error) {
	data, err := io.ReadAll(in.Body)
	if err != nil {
		return filestore.File{}, err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.putInTx = append(f.putInTx, store.InWriteTx(ctx))
	file := filestore.File{ID: "stored-" + in.Name, Path: "/files/" + in.Name, Name: in.Name, MimeType: in.MimeType, Size: int64(len(data))}
	f.files[file.ID] = file
	return file, nil
}

func (f *fakeFiles) Import(context.Context, filestore.ImportInput) (filestore.File, error) {
	return filestore.File{}, errors.ErrUnsupported
}

func (f *fakeFiles) Get(_ context.Context, id string) (filestore.File, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	file, ok := f.files[id]
	if !ok {
		return file, filestore.ErrNotFound
	}
	return file, nil
}

func (f *fakeFiles) Open(context.Context, string) (filestore.Content, error) {
	return filestore.Content{}, errors.ErrUnsupported
}

func (f *fakeFiles) Retain(_ context.Context, id string, owner filestore.Owner) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.retained[owner.Kind+"/"+owner.ID+"/"+id] = true
	return nil
}

func (f *fakeFiles) Release(ctx context.Context, owner filestore.Owner) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if !store.InWriteTx(ctx) {
		return errors.New("release outside the delete transaction")
	}
	f.released = append(f.released, owner.Kind+"/"+owner.ID)
	return nil
}

func (f *fakeFiles) releasedOwners() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.released...)
}

// fakeCredentials signs a subject as "sig:<subject>".
type fakeCredentials struct{}

func (fakeCredentials) Sign(subject string) string { return "sig:" + subject }

func (fakeCredentials) Verify(subject, token string) bool { return token == "sig:"+subject }

func (fakeCredentials) Seal(string, []byte) ([]byte, error) { return nil, errors.ErrUnsupported }

func (fakeCredentials) Open(string, []byte) ([]byte, error) { return nil, errors.ErrUnsupported }

// fakeAttachments resolves each attachment to /attachments/<resource_id>, records the resource ids
// it fetched, and fails while err is set.
type fakeAttachments struct {
	mu      sync.Mutex
	fetched []string
	err     error
}

var _ conversation.Attachments = (*fakeAttachments)(nil)

func (f *fakeAttachments) Fetch(_ context.Context, attachments []contract.Attachment) ([]contract.ProviderAttachment, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(attachments) == 0 {
		return nil, nil
	}
	if f.err != nil {
		return nil, fmt.Errorf("fetch attachments: %w: %w", contract.ErrAttachmentUnavailable, f.err)
	}
	out := make([]contract.ProviderAttachment, len(attachments))
	for i, a := range attachments {
		f.fetched = append(f.fetched, a.ResourceID)
		out[i] = contract.ProviderAttachment{Path: "/attachments/" + a.ResourceID, MimeType: a.MimeType, Name: a.Name}
	}
	return out, nil
}

func (f *fakeAttachments) fail(err error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.err = err
}

func (f *fakeFiles) isRetained(sessionID, id string) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.retained["session/"+sessionID+"/"+id]
}

// fakeJobs queues jobs until the test drains them in FIFO order.
type fakeJobs struct {
	mu   sync.Mutex
	jobs []func(context.Context) error
	errs []error
}

func (j *fakeJobs) Enqueue(_ string, fn func(context.Context) error) {
	j.mu.Lock()
	defer j.mu.Unlock()
	j.jobs = append(j.jobs, fn)
}

func (j *fakeJobs) drain(ctx context.Context) []error {
	for {
		j.mu.Lock()
		if len(j.jobs) == 0 {
			errs := j.errs
			j.errs = nil
			j.mu.Unlock()
			return errs
		}
		fn := j.jobs[0]
		j.jobs = j.jobs[1:]
		j.mu.Unlock()
		if err := fn(ctx); err != nil {
			j.mu.Lock()
			j.errs = append(j.errs, err)
			j.mu.Unlock()
		}
	}
}

type published struct {
	topic   string
	payload any
}

// fakeHub records pushes; check runs on every publish (for example to verify a commit).
type fakeHub struct {
	mu     sync.Mutex
	pushes []published
	check  func(topic string, payload any)
}

func (h *fakeHub) Connect(stream.Audience) (stream.Client, error) { return nil, errors.ErrUnsupported }

func (h *fakeHub) Publish(topic string, payload any) error {
	h.mu.Lock()
	check := h.check
	h.pushes = append(h.pushes, published{topic: topic, payload: payload})
	h.mu.Unlock()
	if check != nil {
		check(topic, payload)
	}
	return nil
}

func (h *fakeHub) PublishTo(stream.Audience, any) error { return nil }

func (h *fakeHub) Close() {}

func (h *fakeHub) all() []published {
	h.mu.Lock()
	defer h.mu.Unlock()
	return append([]published(nil), h.pushes...)
}

// testWorkspace is the default workspace of main sessions created in tests.
const testWorkspace = "/workspace"

type harness struct {
	t       *testing.T
	store   *testStore
	clock   *clock.Manual
	agents  *fakeAgents
	files   *fakeFiles
	attach  *fakeAttachments
	jobs    *fakeJobs
	hub     *fakeHub
	runtime *runtime.Runtime
	engine  *conversation.Engine
}

func newHarness(t *testing.T, maxRunning int) *harness {
	t.Helper()
	h := &harness{
		t: t, store: openTestStore(t), clock: clock.NewManual(time.UnixMilli(1_700_000_000_000)),
		agents: &fakeAgents{}, files: &fakeFiles{files: map[string]filestore.File{}, retained: map[string]bool{}}, attach: &fakeAttachments{},
		jobs: &fakeJobs{}, hub: &fakeHub{},
	}
	logger := slog.New(slog.DiscardHandler)
	repo := New(h.store)
	h.runtime = runtime.New(h.agents, fakeCredentials{}, nil, "")
	h.engine = conversation.New(&conversation.Deps{
		Tx: repo, Repo: repo, Clock: h.clock, IDs: idgen.UUIDv7{}, Runtime: h.runtime,
		Publisher: runtime.NewPublisher(h.hub, logger), Files: runtime.NewFiles(h.files), Attachments: h.attach, Jobs: h.jobs,
		MaxRunningTurns: maxRunning, Logger: logger,
		Providers: []contract.Provider{contract.ProviderScripted, contract.ProviderClaude, contract.ProviderCodex},
		Workspace: func() (string, error) { return testWorkspace, nil },
	})
	return h
}

func (h *harness) q() *db.Queries { return db.New(h.store.read) }

func (h *harness) insertSession(parent, root string) string {
	h.t.Helper()
	uuid, err := idgen.UUIDv7{}.New()
	if err != nil {
		h.t.Fatal(err)
	}
	id := uuid.String()
	now := h.clock.Now().UnixMilli()
	err = h.store.InTx(h.t.Context(), func(ctx context.Context) error {
		return db.New(h.store.DB(ctx)).InsertSession(ctx, db.InsertSessionParams{
			ID: id, ParentSessionID: null(parent), RootSessionID: null(root), Provider: string(contract.ProviderScripted),
			Cwd: "/work", PermissionMode: string(contract.PermissionModeDefault), LastTurnSentAt: now, CreatedAt: now,
		})
	})
	if err != nil {
		h.t.Fatal(err)
	}
	return id
}

func (h *harness) mainSession() string { return h.insertSession("", "") }

func (h *harness) exec(query string, args ...any) {
	h.t.Helper()
	if _, err := h.store.write.ExecContext(h.t.Context(), query, args...); err != nil {
		h.t.Fatal(err)
	}
}

func item(text string) string { return fmt.Sprintf(`{"text":%q,"attachments":[]}`, text) }

func (h *harness) submit(id, text string) contract.SubmitResult {
	h.t.Helper()
	out, err := h.engine.Submit(h.t.Context(), id, contract.SubmitInput{Input: item(text)})
	if err != nil {
		h.t.Fatal(err)
	}
	return out
}

func (h *harness) drain() {
	h.t.Helper()
	for _, err := range h.jobs.drain(h.t.Context()) {
		h.t.Errorf("job failed: %v", err)
	}
}

// start submits text, delivers it and returns the running turn.
func (h *harness) start(id, text string) string {
	h.t.Helper()
	out := h.submit(id, text)
	if out.Turn == nil {
		h.t.Fatalf("submission %s did not open a turn", out.Submission.ID)
	}
	h.drain()
	return out.Turn.ID
}

func (h *harness) session(id string) db.Session {
	h.t.Helper()
	row, err := h.q().GetSession(h.t.Context(), id)
	if err != nil {
		h.t.Fatal(err)
	}
	return row
}

func (h *harness) turn(sessionID, turnID string) db.Turn {
	h.t.Helper()
	row, err := h.q().GetTurn(h.t.Context(), db.GetTurnParams{SessionID: sessionID, ID: turnID})
	if err != nil {
		h.t.Fatal(err)
	}
	return row
}

func (h *harness) queue(id string) contract.QueueContent {
	h.t.Helper()
	out, err := h.engine.GetQueue(h.t.Context(), id)
	if err != nil {
		h.t.Fatal(err)
	}
	return out
}

func (h *harness) eventTypes(id string) []string {
	h.t.Helper()
	rows, err := h.q().ListEvents(h.t.Context(), db.ListEventsParams{SessionID: id, Seq: 0, Limit: 1000})
	if err != nil {
		h.t.Fatal(err)
	}
	out := make([]string, 0, len(rows))
	for i := range rows {
		out = append(out, rows[i].Type)
	}
	return out
}

// emit delivers a provider event through the sink of the session's active native session.
func (h *harness) emit(id string, ev *agentrun.Event) error {
	h.t.Helper()
	native := h.session(id).ActiveNativeSessionID.String
	handle, ok := h.runtime.Handle(native)
	if !ok {
		h.t.Fatalf("session %s has no open native session", id)
	}
	return h.agents.sink(handle).OnEvent(h.t.Context(), ev)
}

func (h *harness) mustEmit(id string, ev *agentrun.Event) {
	h.t.Helper()
	if err := h.emit(id, ev); err != nil {
		h.t.Fatal(err)
	}
}

func completed(status agentrun.TurnStatus) *agentrun.Event {
	return &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: status}
}
