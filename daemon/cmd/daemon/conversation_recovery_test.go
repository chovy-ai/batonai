//go:build dev

package main

import (
	"encoding/json"
	"os"
	"regexp"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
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
	checkConversationPushes(t, f, id, before.Conversation.Cwd, "recovery")
}

func checkConversationPushes(t *testing.T, f *conversationFixture, id, cwd, name string) {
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
		root, err := os.OpenRoot("testdata")
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			if err := root.Close(); err != nil {
				t.Error(err)
			}
		})
		file := name + "-pushes.jsonl"
		if os.Getenv("BATONAI_UPDATE_CONVERSATION_BASELINES") == "1" {
			if err := root.WriteFile(file, []byte(got), 0o600); err != nil {
				t.Fatal(err)
			}
			return
		}
		want, err := root.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		if got != string(want) {
			t.Fatalf("conversation pushes differ from baseline %s:\n%s", file, got)
		}
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
}

// The database snapshot may be visible before the after-commit push.
func waitForConversationSummary(t *testing.T, f *conversationFixture, client stream.Client, version int64) {
	t.Helper()
	for {
		select {
		case delivery := <-client.Deliveries():
			for _, frame := range delivery {
				if frame.Event == nil {
					continue
				}
				if pushedSummaryVersion(t, frame.Payload) >= version {
					return
				}
			}
		case <-f.ctx.Done():
			t.Fatal(f.ctx.Err())
		}
	}
}

func pushedSummaryVersion(t *testing.T, payload any) int64 {
	t.Helper()
	data, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	var push struct {
		Conversations []struct {
			Version int64 `json:"version"`
		} `json:"conversations"`
	}
	if err := json.Unmarshal(data, &push); err != nil {
		t.Fatal(err)
	}
	var maxVersion int64
	for _, conv := range push.Conversations {
		if conv.Version > maxVersion {
			maxVersion = conv.Version
		}
	}
	return maxVersion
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

func TestDevBuildIdleConversationRecoveryKeepsVersion(t *testing.T) {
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
	if after.Conversation.Version != before.Conversation.Version {
		t.Fatalf("idle recovery version: before %d, after %d", before.Conversation.Version, after.Conversation.Version)
	}
}
