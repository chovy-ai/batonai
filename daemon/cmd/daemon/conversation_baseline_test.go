//go:build dev

package main

import (
	"embed"
	"errors"
	"path/filepath"
	"testing"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	agent "github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

//go:embed testdata/*-pushes.jsonl
var conversationBaselines embed.FS

func checkConversationBaseline(t *testing.T, f *conversationFixture, summaries stream.Client, id, name string, snapshot *biz.Snapshot) {
	t.Helper()
	waitForConversationSummary(t, f, summaries, snapshot.Conversation.ListSeq)
	checkConversationPushes(t, f, id, snapshot.Conversation.Cwd, readConversationBaseline(t, name))
}

func readConversationBaseline(t *testing.T, name string) string {
	t.Helper()
	path := filepath.Join("testdata", name+"-pushes.jsonl")
	want, err := conversationBaselines.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(want)
}

const answerScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"fixture"},
  "turns":[
    {"steps":[
      {"emit":"turn.started","turn_ref":"turn-1"},
      {"emit":"interaction.requested","interaction":{"id":"approval","kind":"approval","payload":{"tool":"Bash","input":{}}}},
      {"emit":"interaction.requested","interaction":{"id":"question","kind":"question","payload":{"questions":[{"id":"fixture","text":"Continue?"}]}}},
      {"await_respond":"approval"},
      {"await_respond":"question"},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

func TestDevBuildConversationAnswersAndSteer(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	first := f.submit(t, id, `{"text":"first"}`)
	pending := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	message, err := f.service.Steer(f.ctx, id, `{"text":"steered"}`)
	if err != nil || message.TurnID != first.Turn.ID || message.Text != "steered" {
		t.Fatalf("steer = %+v, %v", message, err)
	}
	answerBaselineInteractions(t, f, id, pending.Turns.Turns[0].Interactions)
	done := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnCompleted
	})
	checkConversationBaseline(t, f, summaries, id, "answers-and-steer", &done)
}

func answerBaselineInteractions(t *testing.T, f *conversationFixture, id string, interactions []biz.Interaction) {
	t.Helper()
	if err := f.service.AnswerInteraction(f.ctx, id, interactions[0].ID, agent.InteractionApproved, `{"scope":"once"}`); err != nil {
		t.Fatal(err)
	}
	if err := f.service.AnswerInteraction(f.ctx, id, interactions[1].ID, agent.InteractionAnswered, `{"answers":{"fixture":["yes"]}}`); err != nil {
		t.Fatal(err)
	}
}

func TestDevBuildConversationAnswersAfterRecovery(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, `{"text":"first"}`)
	before := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	waitForConversationSummary(t, f, summaries, before.Conversation.ListSeq)
	var handle string
	if err := f.storage.DB(f.ctx).QueryRowContext(f.ctx, "SELECT session_id FROM conversation WHERE id = ?", id).Scan(&handle); err != nil {
		t.Fatal(err)
	}
	if err := f.service.Starting(f.ctx); err != nil {
		t.Fatal(err)
	}
	if err := f.agents.Close(f.ctx, handle); err != nil {
		t.Fatal(err)
	}
	after, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil {
		t.Fatal(err)
	}
	interactions := after.Turns.Turns[0].Interactions
	if len(interactions) != 2 || !interactions[0].Detached || !interactions[1].Detached {
		t.Fatalf("recovered interactions = %+v", interactions)
	}
	answerBaselineInteractions(t, f, id, interactions)
	resumed := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Conversation.PendingInteractionCount == 2
	})
	checkConversationBaseline(t, f, summaries, id, "answers-after-recovery", &resumed)
}

func TestDevBuildConversationProviderTurnFailure(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, `{
	  "version":1,
	  "runtime":{"available":true,"version":"fixture"},
	  "start":{"native_ref":"fixture"},
	  "turns":[{"steps":[
	    {"emit":"turn.started","turn_ref":"turn-1"},
	    {"emit":"turn.completed","status":"failed","failure":{"reason":"protocol"}}
	  ]}]
	}`)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, `{"text":"fail the turn"}`)
	failed := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnFailed
	})
	checkConversationBaseline(t, f, summaries, id, "provider-turn-failure", &failed)
}

func TestDevBuildConversationDeletesRunningTurn(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, `{"text":"first"}`)
	running := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	waitForConversationSummary(t, f, summaries, running.Conversation.ListSeq)
	f.submit(t, id, `{"text":"queued"}`)
	if err := f.service.DeleteConversation(f.ctx, id); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.GetConversation(f.ctx, id, 10); !errors.Is(err, biz.ErrNotFound) {
		t.Fatalf("get deleted conversation = %v", err)
	}
	checkConversationPushes(t, f, id, running.Conversation.Cwd, readConversationBaseline(t, "delete-running"))
}
