//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"strings"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestDevBuildSideConversationPreservesBoundaryAndSettings(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, `{
	  "version":1,
	  "runtime":{"available":true,"version":"fixture"},
	  "start":{"native_ref":"fixture"},
	  "turns":[
	    {"steps":[{"emit":"turn.started","turn_ref":"one"},{"emit":"turn.completed","status":"completed"}]},
	    {"steps":[{"emit":"turn.started","turn_ref":"two"},{"emit":"turn.completed","status":"completed"}]}
	  ]
	}`)
	mode := "auto"
	source, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{
		Provider: agent.ProviderScripted, Cwd: t.TempDir(), Settings: biz.SettingsPatch{PermissionMode: &mode},
	})
	if err != nil {
		t.Fatal(err)
	}
	client := f.subscribe(t, source.ID)
	first := f.submit(t, source.ID, `{"text":"visible source history"}`)
	_ = f.wait(t, source.ID, client, func(value *biz.Snapshot) bool { return value.Conversation.Status == "idle" })
	second := f.submit(t, source.ID, `{"text":"later source message"}`)
	_ = f.wait(t, source.ID, client, func(value *biz.Snapshot) bool {
		completion := value.Conversation.Completion
		return value.Conversation.Status == "idle" && completion != nil && completion.TurnID == second.Turn.ID
	})
	input := &biz.CreateSideInput{
		SourceID: source.ID, SourceTurnID: first.Turn.ID, Quote: "selected excerpt",
		RequestID: "side-once",
	}
	side, err := f.service.CreateSideConversation(f.ctx, input)
	if err != nil || side.Side == nil || *side.Side != input.SideLineage || side.Cwd != source.Cwd || side.ID == source.ID {
		t.Fatalf("create side: %+v, %v", side, err)
	}
	checkSideSnapshot(t, f, side.ID, input)
}

func checkSideSnapshot(t *testing.T, f *conversationFixture, id string, input *biz.CreateSideInput) {
	t.Helper()
	view, err := f.service.GetConversation(f.ctx, id, 10)
	if err != nil || view.Settings.PermissionMode != agent.PermissionModeAuto || len(view.Turns.Turns) != 0 {
		t.Fatalf("side snapshot: %+v, %v", view, err)
	}
	var captured string
	err = f.storage.DB(f.ctx).QueryRowContext(f.ctx, "SELECT side_context FROM conversation WHERE id = ?", id).Scan(&captured)
	if err != nil || !strings.Contains(captured, "visible source history") || strings.Contains(captured, "later source message") {
		t.Fatalf("captured prefix: %s, %v", captured, err)
	}
	repeated, err := f.service.CreateSideConversation(f.ctx, input)
	if err != nil || repeated.ID != id {
		t.Fatalf("replayed side: %+v, %v", repeated, err)
	}
	mismatched := *input
	mismatched.Quote = "different excerpt"
	if _, err := f.service.CreateSideConversation(f.ctx, &mismatched); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("conflicting side receipt: %v", err)
	}
}

func TestDevBuildSideTransferIsAtomicAndReplayable(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, `{
	  "version":1,
	  "runtime":{"available":true,"version":"fixture"},
	  "start":{"native_ref":"fixture"},
	  "turns":[{"steps":[{"emit":"turn.started","turn_ref":"one"},{"emit":"turn.completed","status":"completed"}]}]
	}`)
	source := f.create(t)
	if _, err := f.service.UpdateQueue(f.ctx, source, &biz.QueueAction{Type: biz.QueuePause}); err != nil {
		t.Fatal(err)
	}
	selected := f.submit(t, source, `{"text":"move this message"}`)
	second := f.submit(t, source, `{"text":"stay in the parent queue"}`)
	input := &biz.CreateSideInput{
		SourceID: source, RequestID: "transfer-once",
		QueueTransfer: &biz.SideQueueTransfer{SubmissionID: selected.Submission.ID, Revision: selected.Queue.Revision},
	}
	if _, err := f.service.CreateSideConversation(f.ctx, input); !errors.Is(err, biz.ErrQueueRevisionMismatch) {
		t.Fatalf("created a side from a stale queue: %v", err)
	}
	list, err := f.service.ListConversations(f.ctx, 0)
	if err != nil || len(list.Conversations) != 1 {
		t.Fatalf("stale transfer left records: %+v, %v", list.Conversations, err)
	}
	input.QueueTransfer.Revision = second.Queue.Revision
	child, err := f.service.CreateSideConversation(f.ctx, input)
	if err != nil || child.Side == nil || child.Side.SourceID != source {
		t.Fatalf("transfer to side: %+v, %v", child, err)
	}
	final := f.wait(t, child.ID, f.subscribe(t, child.ID), func(view *biz.Snapshot) bool {
		return view.Conversation.Completion != nil
	})
	if len(final.Turns.Turns) != 1 || final.Turns.Turns[0].Messages[0].Text != "move this message" {
		t.Fatalf("wrong submissions in side: %+v", final.Turns.Turns)
	}
	parent, err := f.service.GetConversation(f.ctx, source, 10)
	if err != nil || !parent.Queue.Queue.Paused || len(parent.Queue.Submissions) != 1 ||
		parent.Queue.Submissions[0].ID != second.Submission.ID || len(parent.Turns.Turns) != 0 {
		t.Fatalf("transfer changed the rest of the original queue: %+v, %v", parent, err)
	}
	again, err := f.service.CreateSideConversation(f.ctx, input)
	if err != nil || again.ID != child.ID {
		t.Fatalf("transfer replay after removal: %+v, %v", again, err)
	}
}
