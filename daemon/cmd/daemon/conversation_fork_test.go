//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

const conversationForkScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"original-native-session"},
  "fork":{"native_ref":"branch-native-session"},
  "turns":[
    {"steps":[{"emit":"turn.started","turn_ref":"first"},{"emit":"turn.completed","status":"completed"}]},
    {"steps":[{"emit":"turn.started","turn_ref":"later"},{"emit":"turn.completed","status":"completed"}]}
  ]
}`

func TestDevBuildConversationForkCopiesOnlyTheSelectedPrefix(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, conversationForkScenario)
	source := f.create(t)
	finishForkSource := func(text string) string {
		t.Helper()
		client := f.subscribe(t, source)
		entered := f.submit(t, source, text)
		_ = f.wait(t, source, client, func(value *biz.Snapshot) bool {
			return value.Conversation.Completion != nil && value.Conversation.Completion.TurnID == entered.Turn.ID
		})
		return entered.Turn.ID
	}
	first := finishForkSource(`{"text":"keep first prompt"}`)
	finishForkSource(`{"text":"skip later prompt"}`)
	input := &biz.ForkInput{SourceID: source, SourceTurnID: first, RequestID: "fork-one"}
	child, err := f.service.ForkConversation(f.ctx, input)
	if err != nil || child.ID == source || child.Fork == nil || child.Fork.SourceTurnID != first {
		t.Fatalf("fork failed: %+v, %v", child, err)
	}
	checkCopiedFork(t, f, child.ID, first)
	again, err := f.service.ForkConversation(f.ctx, input)
	if err != nil || again.ID != child.ID {
		t.Fatalf("fork receipt changed: %+v, %v", again, err)
	}
	if err := f.service.DeleteConversation(f.ctx, source); err != nil {
		t.Fatal(err)
	}
	checkCopiedFork(t, f, child.ID, first)
}

func checkCopiedFork(t *testing.T, f *conversationFixture, id, sourceTurn string) {
	t.Helper()
	got, err := f.service.GetConversation(f.ctx, id, 20)
	if err != nil || len(got.Turns.Turns) != 1 || len(got.Queue.Submissions) != 0 {
		t.Fatalf("fork prefix: %+v, %v", got, err)
	}
	turn := got.Turns.Turns[0]
	if turn.Turn.ID == sourceTurn || len(turn.Messages) != 1 || turn.Messages[0].TurnID != turn.Turn.ID ||
		turn.Messages[0].Text != "keep first prompt" || turn.Messages[0].SubmissionID != "" {
		t.Fatalf("copy has wrong turn or message identity: %+v", turn)
	}
	var ref string
	err = f.storage.DB(f.ctx).QueryRowContext(f.ctx, "SELECT native_ref FROM session WHERE owner_id = ?", id).Scan(&ref)
	if err != nil || ref != "branch-native-session" {
		t.Fatalf("expected independent native session, got %q: %v", ref, err)
	}
}

func TestDevBuildConversationForkRefusesMissingNativeState(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, conversationForkScenario)
	source := f.create(t)
	_, err := f.service.ForkConversation(f.ctx, &biz.ForkInput{SourceID: source, RequestID: "empty"})
	if !errors.Is(err, agentrun.ErrForkFailed) {
		t.Fatalf("fork without history: %v", err)
	}
	f.checkOwnerRows(t, 1)
}
