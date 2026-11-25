package example_test

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
	bizexample "github.com/chovy-ai/batonai/daemon/internal/modules/example/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type memRepo struct {
	records map[string]contract.Record
	failPut error
}

func (r *memRepo) Create(_ context.Context, record contract.Record) error {
	if r.failPut != nil {
		return r.failPut
	}
	r.records[record.ID] = record
	return nil
}

func (r *memRepo) Get(_ context.Context, id string) (contract.Record, error) {
	record, ok := r.records[id]
	if !ok {
		return contract.Record{}, contract.ErrNotFound.With("id", id)
	}
	return record, nil
}

type memTx struct {
	depth int
	after []func()
}

func (t *memTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.depth++
	err := fn(ctx)
	t.depth--
	if err != nil {
		if t.depth == 0 {
			t.after = nil
		}
		return err
	}
	if t.depth == 0 {
		hooks := t.after
		t.after = nil
		for _, hook := range hooks {
			hook()
		}
	}
	return nil
}

func (t *memTx) AfterCommit(_ context.Context, fn func()) {
	if t.depth == 0 {
		fn()
		return
	}
	t.after = append(t.after, fn)
}

type memNotifier struct {
	notified []string
}

func (n *memNotifier) NotifyCreated(_ context.Context, recordID string) {
	n.notified = append(n.notified, recordID)
}

func TestRecordManagerSaveAndGet(t *testing.T) {
	t.Parallel()
	repo := &memRepo{records: make(map[string]contract.Record)}
	tx := &memTx{}
	notifier := &memNotifier{}
	mgr := bizexample.NewRecordManager(repo, tx, idgen.UUIDv7{}, notifier)

	record, err := mgr.Save(t.Context(), "hello")
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	if record.Value != "hello" || record.ID == "" {
		t.Fatalf("unexpected record: %+v", record)
	}
	if len(notifier.notified) != 1 || notifier.notified[0] != record.ID {
		t.Fatalf("unexpected notifications: %v", notifier.notified)
	}

	got, err := mgr.Get(t.Context(), record.ID)
	if err != nil || got != record {
		t.Fatalf("Get = %+v, %v", got, err)
	}
	if _, err := mgr.Get(t.Context(), "missing"); !errors.Is(err, contract.ErrNotFound) {
		t.Fatalf("Get missing = %v, want %v", err, contract.ErrNotFound)
	}
}

func TestRecordManagerCreateErrorSkipsNotification(t *testing.T) {
	t.Parallel()
	boom := errors.New("write failed")
	repo := &memRepo{records: make(map[string]contract.Record), failPut: boom}
	notifier := &memNotifier{}
	mgr := bizexample.NewRecordManager(repo, &memTx{}, idgen.UUIDv7{}, notifier)

	if _, err := mgr.Create(t.Context(), "ignored"); !errors.Is(err, boom) {
		t.Fatalf("Create = %v, want %v", err, boom)
	}
	if len(notifier.notified) != 0 {
		t.Fatalf("expected no notifications on failure, got %v", notifier.notified)
	}
}
