package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	modexample "github.com/chovy-ai/batonai/daemon/internal/modules/example"
	examplecontract "github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
	"github.com/chovy-ai/batonai/shared/handshake"
)

func TestExampleTransaction(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	location := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(location.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	storage, cleanup := storeimpl.New(location, clock.System{}, logger)
	defer cleanup()
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	hub := streamimpl.New(clock.System{}, logger)
	client, err := hub.Connect(stream.Renderer)
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	client.Subscribe([]string{"example"})
	select {
	case confirm := <-client.Deliveries():
		if len(confirm) != 1 || len(confirm[0].Subscribed) != 1 || confirm[0].Subscribed[0] != "example" {
			t.Fatalf("unexpected subscription confirmation: %#v", confirm)
		}
	case <-t.Context().Done():
		t.Fatal(t.Context().Err())
	}
	client.Resume(0)
	exampleMod := modexample.New(modexample.Deps{Store: storage, IDs: idgen.UUIDv7{}, Stream: hub, Logger: logger})
	record, err := exampleMod.Service.Save(ctx, "saved")
	if err != nil || record.Value != "saved" {
		t.Fatalf("save example: %v %v", record, err)
	}
	select {
	case <-client.Deliveries():
	default:
		t.Fatal("commit did not publish change")
	}
	if err := verifyRollback(ctx, storage, exampleMod.Service); err != nil {
		t.Fatal(err)
	}
	select {
	case <-client.Deliveries():
		t.Fatal("rollback published a change")
	default:
	}
	if _, err := storage.DB(ctx).ExecContext(ctx, "DELETE FROM example_records"); err == nil {
		t.Fatal("read-only executor accepted write")
	}
}

func verifyRollback(ctx context.Context, storage store.Store, records examplecontract.Service) error {
	stop := errors.New("abort example transaction")
	err := storage.InTx(ctx, func(ctx context.Context) error {
		if _, err := records.Create(ctx, "rolled back"); err != nil {
			return err
		}
		return stop
	})
	if !errors.Is(err, stop) {
		return errors.Join(errors.New("fixture failed to force rollback"), err)
	}
	var count int
	if err := storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM example_records").Scan(&count); err != nil {
		return err
	}
	if count != 1 {
		return errors.New("rollback left unexpected rows")
	}
	return nil
}

func TestNewerDatabaseReason(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	db, err := sqlite.Open(ctx, filepath.Join(paths.Data(), store.Filename), false)
	if err != nil {
		t.Fatal(err)
	}
	_, writeErr := db.ExecContext(ctx, "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY); INSERT INTO schema_migrations VALUES (999)")
	if err := errors.Join(writeErr, db.Close()); err != nil {
		t.Fatal(err)
	}
	storage, cleanup := storeimpl.New(paths, clock.System{}, slog.New(slog.DiscardHandler))
	defer cleanup()
	failure, ok := errors.AsType[*handshake.ProcessError](storage.Starting(ctx))
	if !ok || failure.Reason != handshake.DBNewerThanApp || failure.Reason.ExitCode() != 3 {
		t.Fatalf("unexpected newer database failure: %v", failure)
	}
}
