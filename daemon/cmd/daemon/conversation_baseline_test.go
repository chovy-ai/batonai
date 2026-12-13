//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"bytes"
	"context"
	"embed"
	"encoding/base64"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"testing"

	"go.uber.org/mock/gomock"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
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
	if err := f.storage.DB(f.ctx).QueryRowContext(f.ctx, "SELECT handle FROM session WHERE owner_id = ?", id).Scan(&handle); err != nil {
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

func TestDevBuildConversationImageInputAndOutput(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	runner := NewMockRuntime(gomock.NewController(t))
	f.useAgent(runner)
	png, err := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9J8AAAAASUVORK5CYII=")
	if err != nil {
		t.Fatal(err)
	}
	file, err := f.files.Put(f.ctx, filestore.PutInput{Body: bytes.NewReader(png), Name: "pixel.png", MimeType: "image/png", MaxBytes: 1024})
	if err != nil {
		t.Fatal(err)
	}
	var sink agent.Sink
	gomock.InOrder(
		runner.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(
			func(_ context.Context, _ *agent.Spec, callback agent.Sink) (string, error) {
				sink = callback
				return "image-session", nil
			},
		),
		runner.EXPECT().Send(gomock.Any(), "image-session", gomock.Any()).DoAndReturn(
			func(ctx context.Context, _ string, input *agent.Input) error {
				want := agent.Attachment{Path: file.Path, Name: file.Name, MimeType: "image/png"}
				if len(input.Attachments) != 1 || input.Attachments[0] != want {
					return fmt.Errorf("provider attachment = %+v, want %+v", input.Attachments, want)
				}
				if err := sink.OnEvent(ctx, &agent.Event{Type: agent.EventItemCompleted, Item: &agent.Item{
					ID: "generated-image", Kind: agent.ItemImage, MimeType: "image/png", ImageData: png,
				}}); err != nil {
					return err
				}
				return sink.OnEvent(ctx, &agent.Event{Type: agent.EventTurnCompleted, TurnStatus: agent.TurnCompleted})
			},
		),
	)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, fmt.Sprintf(`{"text":"image","files":[{"file_id":%q}]}`, file.ID))
	completed := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		status := value.Turns.Turns[0].Turn.Status
		return status == agent.TurnCompleted || status == agent.TurnFailed
	})
	checkConversationBaseline(t, f, summaries, id, "image-input-output", &completed)
}

func TestDevBuildConversationInterruptWithMissingHandle(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, answerScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	started := f.submit(t, id, `{"text":"first"}`)
	running := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 2
	})
	waitForConversationSummary(t, f, summaries, running.Conversation.ListSeq)
	f.waitForDispatch(t, id)
	runner := NewMockRuntime(gomock.NewController(t))
	runner.EXPECT().Interrupt(gomock.Any(), gomock.Any()).Return(agent.ErrUnknownSession).Times(2)
	f.useAgent(runner)
	if err := f.service.InterruptTurn(f.ctx, id, started.Turn.ID); err != nil {
		t.Fatal(err)
	}
	done := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Turns.Turns[0].Turn.Status == agent.TurnInterrupted
	})
	checkConversationBaseline(t, f, summaries, id, "interrupt-missing-handle", &done)
}

func TestDevBuildConversationDrainsTwoQueuedSubmissions(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, `{
	  "version":1,
	  "runtime":{"available":true,"version":"fixture"},
	  "start":{"native_ref":"fixture"},
	  "turns":[
	    {"steps":[
	      {"emit":"interaction.requested","interaction":{"id":"approval","kind":"approval","payload":{"tool":"Bash","input":{}}}},
	      {"await_respond":"approval"},
	      {"emit":"turn.completed","status":"completed"}
	    ]},
	    {"match":{"text_contains":"second"},"steps":[{"emit":"turn.completed","status":"completed"}]},
	    {"match":{"text_contains":"third"},"steps":[{"emit":"turn.completed","status":"completed"}]}
	  ]
	}`)
	id := f.create(t)
	client := f.subscribe(t, id)
	summaries := f.subscribeTopics(t, []string{"conversations"})
	f.submit(t, id, `{"text":"first"}`)
	pending := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return value.Conversation.PendingInteractionCount == 1
	})
	second := f.submit(t, id, `{"text":"second"}`)
	third := f.submit(t, id, `{"text":"third"}`)
	if second.Turn != nil || third.Turn != nil ||
		!slices.Equal(third.Queue.SubmissionIDs, []string{second.Submission.ID, third.Submission.ID}) {
		t.Fatalf("queue after third submit = %+v", third)
	}
	approval := pending.Turns.Turns[0].Interactions[0]
	if err := f.service.AnswerInteraction(f.ctx, id, approval.ID, agent.InteractionApproved, "{}"); err != nil {
		t.Fatal(err)
	}
	done := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		turns := value.Turns.Turns
		return len(turns) == 3 && turns[2].Turn.Status == agent.TurnCompleted
	})
	checkConversationBaseline(t, f, summaries, id, "drain-two-submissions", &done)
}
