//go:build dev

package main

import (
	"encoding/json"
	"os"
	"regexp"
	"strings"
	"testing"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"

	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

func TestDevBuildConversationRecoveryPushes(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	f.submit(t, id, `{"text":"first"}`)
	before := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	f.submit(t, id, `{"text":"queued"}`)
	if err := f.service.Starting(f.ctx); err != nil {
		t.Fatal(err)
	}
	replay, err := f.hub.Connect(stream.Renderer)
	if err != nil {
		t.Fatal(err)
	}
	defer replay.Close()
	replay.Subscribe([]string{"conversation/" + id, "conversations"})
	replay.Resume(0)
	want, err := os.ReadFile("testdata/recovery-pushes.jsonl")
	if err != nil {
		t.Fatal(err)
	}
	// Resume enqueues the history in one delivery, after the subscription acknowledgement.
	select {
	case <-replay.Deliveries():
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
	select {
	case delivery := <-replay.Deliveries():
		got := normalizeRecoveryPushes(t, delivery, before.Conversation.Cwd)
		if got != string(want) {
			t.Fatalf("recovery pushes differ from baseline:\n%s", got)
		}
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
}

func normalizeRecoveryPushes(t *testing.T, delivery stream.Delivery, cwd string) string {
	t.Helper()
	uuidPattern := regexp.MustCompile(`[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}`)
	timePattern := regexp.MustCompile(`\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z`)
	var got strings.Builder
	for _, frame := range delivery {
		if frame.Event == nil {
			t.Fatalf("unexpected control frame in recovery replay: %+v", frame)
		}
		data, err := json.Marshal(frame.Payload)
		if err != nil {
			t.Fatal(err)
		}
		got.WriteString(uuidPattern.ReplaceAllString(frame.Event.Topic, "<id>"))
		got.WriteByte(' ')
		body := uuidPattern.ReplaceAllString(string(data), "<id>")
		body = timePattern.ReplaceAllString(body, "<time>")
		got.WriteString(strings.ReplaceAll(body, cwd, "<cwd>"))
		got.WriteByte('\n')
	}
	return got.String()
}

func TestDevBuildIdleConversationRecoveryKeepsListSequence(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	f.submit(t, id, `{"text":"first"}`)
	pending := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	approval := pending.Turns.Turns[0].Interactions[0]
	if err := f.service.AnswerInteraction(f.ctx, id, approval.ID, "approved", `{"scope":"once"}`); err != nil {
		t.Fatal(err)
	}
	before := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.Status == "idle"
	})
	if err := f.service.Starting(f.ctx); err != nil {
		t.Fatal(err)
	}
	after, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil {
		t.Fatal(err)
	}
	if after.Conversation.ListSeq != before.Conversation.ListSeq {
		t.Fatalf("idle recovery list sequence: before %d, after %d", before.Conversation.ListSeq, after.Conversation.ListSeq)
	}
}
