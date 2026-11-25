package main

import (
	"strings"
	"testing"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"

	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

func TestMemoryDocumentRoundTrip(t *testing.T) {
	t.Parallel()
	client, id := memoryDocumentAgent(t)
	const path = "reference/guide.md"
	before := readTestMemory(t, client, id, path)
	if !strings.HasPrefix(before.GetDocument(), "---\n") || !strings.HasSuffix(before.GetDocument(), "---\nOriginal body.") {
		t.Fatalf("ReadMemory returned document %q", before.GetDocument())
	}
	// Source and timestamps can be edited in the editor, but the daemon owns their values.
	const document = "---\r\ntitle: Updated\r\ndescription: New description\r\ncreated_at: 1900-01-01\r\nupdated_at: {fake: time}\r\nsource: [fake, source]\r\n---\r\nNew body.\r\n"
	request := &v1.WriteMemoryDocumentRequest{AgentId: id, Path: path, Document: document, ExpectedUpdatedAt: before.GetUpdatedAt()}
	updated := writeTestMemoryDocument(t, client, request, 0)
	if updated.GetTitle() != "Updated" || updated.GetDescription() != "New description" || updated.GetBody() != "New body.\r\n" ||
		updated.GetSource() != "user" || !proto.Equal(updated.GetCreatedAt(), before.GetCreatedAt()) ||
		!updated.GetUpdatedAt().AsTime().After(before.GetUpdatedAt().AsTime()) {
		t.Fatalf("unexpected edited entry: %v", updated)
	}
	if strings.Contains(updated.GetDocument(), "fake") || !proto.Equal(updated, readTestMemory(t, client, id, path)) {
		t.Fatalf("write response differs from the canonical document: %v", updated)
	}
	writeTestMemoryDocument(t, client, request, 206014)
	request.ExpectedUpdatedAt = nil
	overwritten := writeTestMemoryDocument(t, client, request, 0)
	checkTrashDocument(t, client, id, overwritten)
}

func TestMemoryDocumentValidation(t *testing.T) {
	t.Parallel()
	client, id := memoryDocumentAgent(t)
	const path = "reference/guide.md"
	before := readTestMemory(t, client, id, path)
	for _, tc := range []struct {
		name     string
		document string
		code     int32
	}{
		{name: "missing title", document: "---\ndescription: Summary\n---\nBody", code: 206017},
		{name: "missing description", document: "---\ntitle: Title\n---\nBody", code: 206017},
		{name: "no frontmatter", document: "Body", code: 206017},
		{name: "broken YAML", document: "---\ntitle: [bad\ndescription: Summary\n---\nBody", code: 206017},
		{name: "blank body", document: "---\ntitle: Title\ndescription: Summary\n---\n \t", code: 206017},
		{name: "long title", document: "---\ntitle: " + strings.Repeat("界", 101) + "\ndescription: Summary\n---\nBody", code: 206017},
		{name: "long description", document: "---\ntitle: Title\ndescription: " + strings.Repeat("界", 201) + "\n---\nBody", code: 206017},
		{name: "oversized body", document: "---\ntitle: Title\ndescription: Summary\n---\n" + strings.Repeat("x", 8193), code: 206015},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			writeTestMemoryDocument(t, client, &v1.WriteMemoryDocumentRequest{
				AgentId: id, Path: path, Document: tc.document, ExpectedUpdatedAt: before.GetUpdatedAt(),
			}, tc.code)
			if !proto.Equal(before, readTestMemory(t, client, id, path)) {
				t.Fatal("failed write changed the entry")
			}
		})
	}
}

func memoryDocumentAgent(t *testing.T) (daemonv1connect.AgentMemoryServiceClient, string) {
	t.Helper()
	ctx := t.Context()
	mod, _, _ := newAgentDefinitions(t)
	value, err := mod.Definitions.CreateAgent(ctx, &agentcontract.Input{Name: new("Memory fixture"), Provider: new("codex")})
	if err != nil {
		t.Fatal(err)
	}
	_, err = mod.Memory.WriteMemory(ctx, agentcontract.MemoryAccess{AgentID: value.ID}, &agentcontract.MemoryWrite{
		Path: "reference/guide.md", Title: "Guide", Description: "Summary", Body: "Original body.",
	})
	if err != nil {
		t.Fatal(err)
	}
	srv := mountConnectRoutes(t, mod.ConnectRoutes)
	return daemonv1connect.NewAgentMemoryServiceClient(srv.Client(), srv.URL), value.ID
}

func readTestMemory(t *testing.T, client daemonv1connect.AgentMemoryServiceClient, id, path string) *v1.MemoryEntry {
	t.Helper()
	response, err := client.ReadMemory(t.Context(), connect.NewRequest(&v1.ReadMemoryRequest{AgentId: id, Path: path}))
	if err != nil || response.Msg.GetCode() != 0 {
		t.Fatalf("ReadMemory = %v, %v", response, err)
	}
	return response.Msg.GetData().GetEntry()
}

func writeTestMemoryDocument(t *testing.T, client daemonv1connect.AgentMemoryServiceClient, request *v1.WriteMemoryDocumentRequest, code int32) *v1.MemoryEntry {
	t.Helper()
	response, err := client.WriteMemoryDocument(t.Context(), connect.NewRequest(request))
	if err != nil || response.Msg.GetCode() != code || (code != 0 && response.Msg.GetData() != nil) {
		t.Fatalf("WriteMemoryDocument = %v, %v, want code %d", response, err, code)
	}
	return response.Msg.GetData().GetEntry()
}

func checkTrashDocument(t *testing.T, client daemonv1connect.AgentMemoryServiceClient, id string, want *v1.MemoryEntry) {
	t.Helper()
	ctx := t.Context()
	deleted, err := client.DeleteMemory(ctx, connect.NewRequest(&v1.DeleteMemoryRequest{AgentId: id, Path: want.GetPath()}))
	if err != nil || deleted.Msg.GetCode() != 0 {
		t.Fatalf("DeleteMemory = %v, %v", deleted, err)
	}
	list, err := client.ListTrash(ctx, connect.NewRequest(&v1.ListTrashRequest{AgentId: id}))
	if err != nil || list.Msg.GetCode() != 0 || len(list.Msg.GetData().GetEntries()) != 1 {
		t.Fatalf("ListTrash = %v, %v", list, err)
	}
	path := list.Msg.GetData().GetEntries()[0].GetTrashPath()
	read, err := client.ReadTrash(ctx, connect.NewRequest(&v1.ReadTrashRequest{AgentId: id, TrashPath: path}))
	if err != nil || read.Msg.GetCode() != 0 || !proto.Equal(read.Msg.GetData().GetEntry(), want) {
		t.Fatalf("ReadTrash = %v, %v, want %v", read, err, want)
	}
}

func TestMemoryDocumentMissingEntry(t *testing.T) {
	t.Parallel()
	client, id := memoryDocumentAgent(t)
	writeTestMemoryDocument(t, client, &v1.WriteMemoryDocumentRequest{
		AgentId: id, Path: "reference/absent.md", Document: "---\ntitle: Title\ndescription: Summary\n---\nBody",
	}, 206012)
}
