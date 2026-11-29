package service

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func TestProtocolSamples(t *testing.T) {
	t.Parallel()
	at := time.Date(2026, time.November, 21, 10, 0, 0, 0, time.UTC)
	conversation := contract.Conversation{
		ID: "c1", ListSeq: 12, Provider: "codex", Title: "Check tests", Cwd: "/repo",
		Status: "idle", Pinned: true, QueueCount: 1, LastMessagePreview: "Done", CreatedAt: at, UpdatedAt: at, LastTurnSentAt: &at,
		Completion: &contract.CompletionPosition{TurnID: "t3", Seq: 10}, ReadCompletionSeq: 10,
	}
	settings := contract.Settings{Model: "fixture", ReasoningEffort: "high", ServiceTier: "default", PermissionMode: "auto"}
	started := contract.Turn{ID: "t3", Index: 3, Status: "running", StartedAt: at}
	ended := started
	ended.Status, ended.CompletedAt = "completed", new(at.Add(time.Second))
	ended.Usage = &contract.Usage{InputTokens: 1200, CachedInputTokens: 800, OutputTokens: 300, ReasoningTokens: 10, CostUSD: 0.01}
	user := contract.Message{
		ID: "m1", TurnID: "t3", Role: "user", SubmissionID: "s1", Text: "Check tests",
		Files: []contract.FileRef{{ID: "f1", Name: "code.png", MimeType: "image/png", Size: 48213}},
		Paths: []contract.PathRef{{Path: "/repo/tests", Kind: "directory"}}, CreatedAt: at,
	}
	assistant := contract.Message{
		ID: "m2", TurnID: "t3", Role: "assistant", Text: "Done",
		Files: []contract.FileRef{}, Paths: []contract.PathRef{}, CreatedAt: at,
	}
	request := json.RawMessage(`{"tool":"Bash","command":"go test ./...","cwd":"/repo","paths":[],"reason":"","input":{"keep_this_key":true}}`)
	question := json.RawMessage(`{"questions":[{"id":"q_key","header":"Scope","text":"Which packages?","options":[{"label":"All","description":""}],"multi_select":false,"allow_other":true,"secret":false}]}`)
	answer := json.RawMessage(`{"scope":"once","answers":{"q_key":["All"]},"msg":""}`)
	pending := contract.Interaction{ID: "q1", TurnID: "t3", ItemID: "i3", Kind: "approval", Status: "pending", CreatedAt: at, Request: request}
	resolved := contract.Interaction{
		ID: "q2", TurnID: "t3", Kind: "question", Status: "answered", Detached: true, CreatedAt: at,
		ResolvedAt: new(at), Request: question, Answer: answer,
	}
	sub := contract.Submission{
		ID: "s4", Status: "queued", CreatedAt: at, RequestID: "fixture-submit-4",
		Item: json.RawMessage(`{"text":"Check more tests","files":[],"paths":[],"reasoning_effort":null}`),
	}
	q := contract.Queue{Revision: 7, Paused: true, Reason: &contract.Reason{Code: 202021, Msg: "Previous turn failed"}, SubmissionIDs: []string{"s4"}}
	fixtures := protocolFixtures(t, &sampleResources{conversation, settings, started, ended, user, assistant, pending, resolved, sub, q})
	for name, value := range fixtures {
		checkSample(t, name, value)
	}
}

type sampleResources struct {
	conversation      contract.Conversation
	settings          contract.Settings
	started, ended    contract.Turn
	user, assistant   contract.Message
	pending, resolved contract.Interaction
	submission        contract.Submission
	queue             contract.Queue
}

func protocolFixtures(t *testing.T, sample *sampleResources) map[string]any {
	t.Helper()
	events := sampleEvents(t, sample)
	final := make([]contract.Event, 0, len(events))
	for i := range events {
		ev := &events[i]
		if ev.Final && ev.TurnID != "" {
			final = append(final, *ev)
		}
	}
	content := contract.TurnContent{
		Turn: sample.ended, Messages: []contract.Message{sample.user, sample.assistant},
		Events: final, Interactions: []contract.Interaction{sample.pending, sample.resolved},
	}
	seq := int64(len(events))
	resource := contract.Snapshot{
		Conversation: sample.conversation, Settings: sample.settings, LastSeq: seq,
		Turns: contract.TurnPage{Turns: []contract.TurnContent{content}, HasOlderTurns: true},
		Queue: contract.QueueContent{Queue: sample.queue, Submissions: []contract.Submission{sample.submission}},
	}
	fixtures := map[string]any{
		"conversation-summaries":       map[string]any{"type": contract.PushSummaries, "list_seq": 12, "conversations": []contract.Conversation{sample.conversation}},
		"conversation-deleted":         map[string]any{"type": contract.PushDeleted, "list_seq": 13, "conversation_id": "c1"},
		"conversation-events":          map[string]any{"type": contract.PushEvents, "conversation_id": "c1", "from_seq": 1, "to_seq": seq, "events": events},
		"conversation-events-overflow": map[string]any{"type": contract.PushEvents, "conversation_id": "c1", "to_seq": seq},
		"request-approval":             sample.pending.Request,
		"request-question":             sample.resolved.Request,
		"answer":                       sample.resolved.Answer,
		"get-conversation-response":    &v1.GetConversationResponse{Msg: "ok", Data: snapshot(&resource)},
		"list-turns-response":          &v1.ListTurnsResponse{Msg: "ok", Data: &v1.ListTurnsData{Turns: []*v1.TurnContent{turnContent(&content)}, HasOlderTurns: true}},
		"list-events-response":         &v1.ListEventsResponse{Msg: "ok", Data: &v1.ListEventsData{Events: mapSlice(events, event), LastSeq: seq}},
		"list-conversations-response": &v1.ListConversationsResponse{Msg: "ok", Data: &v1.ListConversationsData{
			ListSeq: 12, Conversations: []*v1.Conversation{summary(&sample.conversation)},
			Projects: []*v1.FolderProject{folderProject(&contract.FolderProject{ID: "unassigned", Path: "/workspace", Default: true})},
		}},
	}
	return fixtures
}

func sampleEvents(t *testing.T, sample *sampleResources) []contract.Event {
	t.Helper()
	var events []contract.Event
	var turnSeq int64
	for _, row := range []struct {
		typ, turnID, itemID string
		final               bool
		payload             any
	}{
		{"message.created", "t3", "", true, sample.user},
		{"turn.started", "t3", "", false, sample.started},
		{"item.started", "t3", "i3", false, json.RawMessage(`{"item_id":"i3","kind":"command","status":"in_progress","command":"go test ./...","input":{"keep_this_key":42}}`)},
		{"item.delta", "t3", "i3", false, json.RawMessage(`{"field":"output","text":"ok"}`)},
		{"item.updated", "t3", "i3", false, json.RawMessage(`{"elapsed_ms":1200}`)},
		{"interaction.requested", "t3", "", true, &sample.pending},
		{"interaction.resolved", "t3", "", true, &sample.resolved},
		{"item.completed", "t3", "i3", true, json.RawMessage(`{"item_id":"i3","kind":"command","status":"completed","command":"go test ./...","output":"ok","result":{"keep_result_key":42}}`)},
		{"message.created", "t3", "", true, sample.assistant},
		{"turn.completed", "t3", "", true, sample.ended},
		{"queue.updated", "", "", true, sample.queue},
		{"submission.updated", "", "", true, sample.submission},
		{"conversation.updated", "", "", true, map[string]any{"settings": sample.settings}},
	} {
		payload, err := json.Marshal(row.payload)
		if err != nil {
			t.Fatal(err)
		}
		ev := contract.Event{
			Seq: int64(len(events) + 1), TurnID: row.turnID, ItemID: row.itemID, Type: row.typ,
			Final: row.final, CreatedAt: sample.started.StartedAt, Payload: payload,
		}
		if row.turnID != "" {
			turnSeq++
			ev.TurnSeq = turnSeq
		}
		if row.itemID != "" {
			ev.FirstSeq, ev.FirstAt = 3, &sample.started.StartedAt
		}
		events = append(events, ev)
	}
	return events
}

func checkSample(t *testing.T, name string, value any) {
	t.Helper()
	var data []byte
	var err error
	if response, ok := value.(proto.Message); ok {
		data, err = (protojson.MarshalOptions{UseProtoNames: true, EmitDefaultValues: true, Indent: "  "}).Marshal(response)
	} else {
		data, err = json.MarshalIndent(value, "", "  ")
	}
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join("..", "..", "..", "..", "..", "..", "samples", "agent-conversation", name+".json")
	data = append(data, '\n')
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Close(); err != nil {
			t.Error(err)
		}
	})
	if os.Getenv("BATONAI_UPDATE_CONVERSATION_SAMPLES") == "1" {
		if err := root.WriteFile(filepath.Base(path), data, 0o600); err != nil {
			t.Fatal(err)
		}
		return
	}
	existing, err := root.ReadFile(filepath.Base(path))
	if err != nil {
		t.Fatal(err)
	}
	var want, got any
	if err := json.Unmarshal(data, &want); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(existing, &got); err != nil {
		t.Fatal(err)
	}
	expected, err := json.Marshal(want)
	if err != nil {
		t.Fatal(err)
	}
	actual, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(actual, expected) {
		t.Errorf("sample %s is stale; rerun with BATONAI_UPDATE_CONVERSATION_SAMPLES=1", name)
	}
}
