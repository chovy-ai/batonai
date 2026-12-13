//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	_ "embed"
	"encoding/json"
	"regexp"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

//go:embed testdata/recovery-pushes.jsonl
var recoveryPushes string

//go:embed testdata/automatic-queue-pushes.jsonl
var automaticQueuePushes string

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
	checkConversationPushes(t, f, id, before.Conversation.Cwd, recoveryPushes)
}

func checkConversationPushes(t *testing.T, f *conversationFixture, id, cwd, want string) {
	t.Helper()
	replay, err := f.hub.Connect(stream.Renderer)
	if err != nil {
		t.Fatal(err)
	}
	defer replay.Close()
	replay.Subscribe([]string{"conversation/" + id, "conversations"})
	replay.Resume(0)
	// Resume enqueues the history in one delivery, after the subscription acknowledgement.
	select {
	case <-replay.Deliveries():
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
	select {
	case delivery := <-replay.Deliveries():
		got := normalizeConversationPushes(t, delivery, cwd)
		if got != want {
			t.Fatalf("conversation pushes differ from baseline:\n%s", got)
		}
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
}

// The database snapshot may be visible before the after-commit push.
func waitForConversationSummary(t *testing.T, f *conversationFixture, client stream.Client, seq int64) {
	t.Helper()
	for {
		select {
		case delivery := <-client.Deliveries():
			for _, frame := range delivery {
				if frame.Event == nil {
					continue
				}
				if pushedListSequence(t, frame.Payload) == seq {
					return
				}
			}
		case <-f.ctx.Done():
			t.Fatal(f.ctx.Err())
		}
	}
}

func pushedListSequence(t *testing.T, payload any) int64 {
	t.Helper()
	data, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	var summary struct {
		ListSeq int64 `json:"list_seq"`
	}
	if err := json.Unmarshal(data, &summary); err != nil {
		t.Fatal(err)
	}
	return summary.ListSeq
}

func normalizeConversationPushes(t *testing.T, delivery stream.Delivery, cwd string) string {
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
