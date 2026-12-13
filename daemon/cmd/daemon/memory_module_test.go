//go:build legacy

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"connectrpc.com/connect"

	modmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

func TestMemoryModuleConnectAndToolRPCs(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	mod := modmemory.New(&modmemory.Deps{
		Paths:  paths,
		Clock:  clock.System{},
		IDs:    idgen.UUIDv7{},
		Logger: slog.New(slog.DiscardHandler),
	})

	// Attach a user store for session s-1 and commit.
	prep, err := mod.Sessions.PrepareTurn(ctx, &memorycontract.PrepareTurnInput{
		SessionID: "s-1",
		Source:    "assistant",
		Mounts:    []memorycontract.MountRequest{{OwnerKind: memorycontract.OwnerUser}},
		FirstTurn: true,
	})
	if err != nil || !prep.Attached || len(prep.WritableDirs) != 1 {
		t.Fatalf("PrepareTurn = %+v, %v", prep, err)
	}
	prep.Commit(ctx)

	if err := os.WriteFile(filepath.Join(prep.WritableDirs[0], "MEMORY.md"), []byte("# User\nReply in Chinese.\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	connectSrv := mountConnectRoutes(t, mod.ConnectRoutes)
	toolSrv := mountConnectRoutes(t, mod.ToolRoutes)
	memClient := daemonv1connect.NewMemoryServiceClient(connectSrv.Client(), connectSrv.URL)
	toolClient := daemonv1connect.NewMemoryToolServiceClient(toolSrv.Client(), toolSrv.URL)

	// Unauthenticated memory_mark tool call succeeds for mounted owner_kind.
	markRes, err := toolClient.MarkMemory(ctx, connect.NewRequest(&v1.MarkMemoryRequest{
		SessionId: "s-1",
		OwnerKind: string(memorycontract.OwnerUser),
		Reason:    "User prefers short responses",
	}))
	if err != nil || markRes.Msg.GetCode() != 0 || !strings.HasPrefix(markRes.Msg.GetData().GetPath(), "marks/") {
		t.Fatalf("MarkMemory = %v, %v", markRes, err)
	}

	// Unmounted owner_kind fails with ErrSessionNotAttached (216005).
	badMark, err := toolClient.MarkMemory(ctx, connect.NewRequest(&v1.MarkMemoryRequest{
		SessionId: "s-1",
		OwnerKind: string(memorycontract.OwnerAgent),
		Reason:    "Not mounted",
	}))
	if err != nil || badMark.Msg.GetCode() != memorycontract.ErrSessionNotAttached.Code() {
		t.Fatalf("unmounted MarkMemory = %v, %v", badMark, err)
	}

	// Read-only browsing lists the store, files, and content.
	listRes, err := memClient.ListMemoryStores(ctx, connect.NewRequest(&v1.ListMemoryStoresRequest{}))
	if err != nil || listRes.Msg.GetCode() != 0 || len(listRes.Msg.GetData().GetStores()) != 1 {
		t.Fatalf("ListMemoryStores = %v, %v", listRes, err)
	}
	filesRes, err := memClient.ListMemoryFiles(ctx, connect.NewRequest(&v1.ListMemoryFilesRequest{
		OwnerKind: string(memorycontract.OwnerUser),
		OwnerId:   memorycontract.LocalUserID,
	}))
	if err != nil || filesRes.Msg.GetCode() != 0 || len(filesRes.Msg.GetData().GetFiles()) != 2 {
		t.Fatalf("ListMemoryFiles = %v, %v", filesRes, err)
	}
	readRes, err := memClient.ReadMemoryFile(ctx, connect.NewRequest(&v1.ReadMemoryFileRequest{
		OwnerKind: string(memorycontract.OwnerUser),
		OwnerId:   memorycontract.LocalUserID,
		Path:      "MEMORY.md",
	}))
	if err != nil || readRes.Msg.GetCode() != 0 || !strings.Contains(readRes.Msg.GetData().GetFile().GetContent(), "Reply in Chinese.") {
		t.Fatalf("ReadMemoryFile = %v, %v", readRes, err)
	}

	// Path traversal rejected with ErrInvalidPath (216003).
	badPath, err := memClient.ReadMemoryFile(ctx, connect.NewRequest(&v1.ReadMemoryFileRequest{
		OwnerKind: string(memorycontract.OwnerUser),
		OwnerId:   memorycontract.LocalUserID,
		Path:      "../.memory/dreaming.json",
	}))
	if err != nil || badPath.Msg.GetCode() != memorycontract.ErrInvalidPath.Code() {
		t.Fatalf("traversal ReadMemoryFile = %v, %v", badPath, err)
	}

	// Settings update round-trip.
	updRes, err := memClient.UpdateMemorySettings(ctx, connect.NewRequest(&v1.UpdateMemorySettingsRequest{
		Settings: &v1.MemorySettings{
			DreamingProvider:        "claude",
			DreamingModel:           "claude-opus-4-6",
			DreamingReasoningEffort: "high",
			DreamingHour:            4,
		},
	}))
	if err != nil || updRes.Msg.GetCode() != 0 || updRes.Msg.GetData().GetSettings().GetDreamingHour() != 4 {
		t.Fatalf("UpdateMemorySettings = %v, %v", updRes, err)
	}
	getRes, err := memClient.GetMemorySettings(ctx, connect.NewRequest(&v1.GetMemorySettingsRequest{}))
	if err != nil || getRes.Msg.GetCode() != 0 || getRes.Msg.GetData().GetSettings().GetDreamingModel() != "claude-opus-4-6" {
		t.Fatalf("GetMemorySettings = %v, %v", getRes, err)
	}
}
