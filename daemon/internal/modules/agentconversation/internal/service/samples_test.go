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
		ID: "c1", Version: 11, Provider: "codex", AgentID: "router", Title: "Check tests", Cwd: "/workspace",
		Status: "idle", Pinned: true, QueueCount: 1, CreatedAt: at, LastTurnSentAt: at,
		Completion: &contract.CompletionPosition{TurnID: "t3", Seq: 8}, ReadCompletionSeq: 8,
	}
	settings := contract.Settings{Model: "fixture", ReasoningEffort: "high", ServiceTier: "default", PermissionMode: "auto"}
	started := contract.Turn{ID: "t3", Index: 3, Status: "running", StartedAt: at}
	ended := started
	ended.Status, ended.CompletedAt = "completed", new(at.Add(time.Second))
	ended.Usage = &contract.Usage{InputTokens: 1200, CachedInputTokens: 800, OutputTokens: 300, ReasoningTokens: 10, CostUSD: 0.01}
	user := contract.Message{
		ID: "m1", TurnID: "t3", Seq: 1, SubmissionID: "s1", Text: "Check tests",
		Files: []contract.FileRef{{ID: "f1", Name: "code.png", MimeType: "image/png", Size: 48213}},
		Paths: []contract.PathRef{{Path: "/repo/tests", Kind: "directory"}}, CreatedAt: at,
	}
	request := json.RawMessage(`{"tool":"Bash","command":"go test ./...","cwd":"/workspace","paths":[],"reason":"","input":{"keep_this_key":true}}`)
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
	items := []contract.SessionItem{
		{
			ItemID: "i3", Seq: 3, TurnID: "t3", Kind: contract.ItemCommand, Status: contract.ItemCompleted,
			Payload:   json.RawMessage(`{"item_id":"i3","kind":"command","status":"completed","command":"go test ./...","output":"ok","result":{"keep_result_key":42}}`),
			UpdatedAt: at,
		},
		{
			ItemID: "i4", Seq: 7, TurnID: "t3", Kind: contract.ItemAssistantText, Status: contract.ItemCompleted,
			Payload:   json.RawMessage(`{"item_id":"i4","kind":"assistant_text","status":"completed","text":"Done"}`),
			UpdatedAt: at,
		},
	}
	fixtures := protocolFixtures(t, &sampleResources{conversation, settings, started, ended, user, items, pending, resolved, sub, q})
	for name, value := range fixtures {
		checkSample(t, name, value)
	}
}

type sampleResources struct {
	conversation      contract.Conversation
	settings          contract.Settings
	started, ended    contract.Turn
	user              contract.Message
	items             []contract.SessionItem
	pending, resolved contract.Interaction
	submission        contract.Submission
	queue             contract.Queue
}

func protocolFixtures(t *testing.T, sample *sampleResources) map[string]any {
	t.Helper()
	events := sampleEvents(t, sample)
	content := contract.TurnContent{
		Turn: sample.ended, Messages: []contract.Message{sample.user},
		Items: sample.items, Interactions: []contract.Interaction{sample.pending, sample.resolved},
	}
	seq := int64(len(events))
	resource := contract.Snapshot{
		Conversation: sample.conversation, Settings: sample.settings, LastSeq: seq,
		Turns: contract.TurnPage{Turns: []contract.TurnContent{content}, HasOlderTurns: true},
		Queue: contract.QueueContent{Queue: sample.queue, Submissions: []contract.Submission{sample.submission}},
	}
	snap, err := snapshot(&resource)
	if err != nil {
		t.Fatal(err)
	}
	tc, err := turnContent(&content)
	if err != nil {
		t.Fatal(err)
	}
	return map[string]any{
		"conversation-summaries":       map[string]any{"type": contract.PushSummaries, "conversations": []contract.Conversation{sample.conversation}},
		"conversation-deleted":         map[string]any{"type": contract.PushDeleted, "conversation_id": "c1"},
		"conversation-events":          map[string]any{"type": contract.PushEvents, "conversation_id": "c1", "from_seq": 1, "to_seq": seq, "events": events},
		"conversation-events-overflow": map[string]any{"type": contract.PushEvents, "conversation_id": "c1", "to_seq": seq},
		"request-approval":             sample.pending.Request,
		"request-question":             sample.resolved.Request,
		"answer":                       sample.resolved.Answer,
		"get-conversation-response":    &v1.GetConversationResponse{Msg: "ok", Data: snap},
		"list-turns-response":          &v1.ListTurnsResponse{Msg: "ok", Data: &v1.ListTurnsData{Turns: []*v1.TurnContent{tc}, HasOlderTurns: true}},
		"list-events-response":         &v1.ListEventsResponse{Msg: "ok", Data: &v1.ListEventsData{Events: mapSlice(events, event), LastSeq: seq}},
		"list-conversations-response": &v1.ListConversationsResponse{Msg: "ok", Data: &v1.ListConversationsData{
			Conversations: []*v1.Conversation{summary(&sample.conversation)},
			ProviderPermissions: []*v1.ProviderPermission{
				{Provider: string(contract.ProviderCodex), PermissionMode: string(contract.PermissionModeAuto)},
			},
		}},
	}
}

func sampleEvents(t *testing.T, sample *sampleResources) []contract.Event {
	t.Helper()
	var events []contract.Event
	for _, row := range []struct {
		typ, turnID, itemID string
		firstSeq            int64
		payload             any
	}{
		{contract.EventMessageCreated, "t3", "", 0, sample.user},
		{contract.EventTurnStarted, "t3", "", 0, sample.started},
		{contract.EventItemStarted, "t3", "i3", 3, json.RawMessage(`{"item_id":"i3","kind":"command","status":"in_progress","command":"go test ./...","input":{"keep_this_key":42}}`)},
		{contract.EventInteractionRequested, "t3", "", 0, &sample.pending},
		{contract.EventInteractionResolved, "t3", "", 0, &sample.resolved},
		{contract.EventItemCompleted, "t3", "i3", 3, json.RawMessage(`{"item_id":"i3","kind":"command","status":"completed","command":"go test ./...","output":"ok","result":{"keep_result_key":42}}`)},
		{contract.EventItemCompleted, "t3", "i4", 7, json.RawMessage(`{"item_id":"i4","kind":"assistant_text","status":"completed","text":"Done"}`)},
		{contract.EventTurnCompleted, "t3", "", 0, sample.ended},
		{contract.EventQueueUpdated, "", "", 0, sample.queue},
		{contract.EventSubmissionUpdated, "", "", 0, sample.submission},
		{contract.EventConversationUpdated, "", "", 0, map[string]any{"settings": sample.settings}},
	} {
		payload, err := json.Marshal(row.payload)
		if err != nil {
			t.Fatal(err)
		}
		events = append(events, contract.Event{
			Seq:       int64(len(events) + 1),
			TurnID:    row.turnID,
			ItemID:    row.itemID,
			Type:      row.typ,
			CreatedAt: sample.started.StartedAt,
			FirstSeq:  row.firstSeq,
			Payload:   payload,
		})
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
	path := filepath.Join("..", "..", "..", "..", "..", "..", "frontend", "samples", "agent-conversation", name+".json")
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
