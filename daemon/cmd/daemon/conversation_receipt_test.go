//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestDevBuildConversationCreationReceiptSurvivesDeletion(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	input := biz.CreateInput{Provider: agent.ProviderScripted, RequestID: "create-once"}
	first, err := f.service.CreateConversation(f.ctx, &input)
	if err != nil {
		t.Fatal(err)
	}
	repeated, err := f.service.CreateConversation(f.ctx, &input)
	if err != nil || repeated.ID != first.ID || repeated.ListSeq != first.ListSeq {
		t.Fatalf("replayed creation: %+v, %v", repeated, err)
	}
	changed := input
	changed.Cwd = t.TempDir()
	if _, err := f.service.CreateConversation(f.ctx, &changed); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("conflicting creation: %v", err)
	}
	if err := f.service.DeleteConversation(f.ctx, first.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.CreateConversation(f.ctx, &input); !errors.Is(err, biz.ErrNotFound) {
		t.Fatalf("receipt resurrected a deleted conversation: %v", err)
	}
}

func TestDevBuildConversationSubmissionReceiptPreventsDuplicateQueueEntries(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	if _, err := f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{Type: biz.QueuePause}); err != nil {
		t.Fatal(err)
	}
	input := biz.SubmitInput{Item: `{"text":"save this once"}`, RequestID: "submit-once"}
	first, err := f.service.Submit(f.ctx, id, input)
	if err != nil {
		t.Fatal(err)
	}
	repeated, err := f.service.Submit(f.ctx, id, input)
	if err != nil || repeated.Submission.ID != first.Submission.ID || repeated.Queue.Revision != first.Queue.Revision ||
		repeated.Submission.RequestID != input.RequestID || len(repeated.Queue.SubmissionIDs) != 1 {
		t.Fatalf("replayed submission: %+v, %v", repeated, err)
	}
	changed := input
	changed.Item = `{"text":"different text"}`
	if _, err := f.service.Submit(f.ctx, id, changed); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("conflicting submission: %v", err)
	}
	if _, err := f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{
		Type: biz.QueueRemove, Revision: first.Queue.Revision, SubmissionID: first.Submission.ID,
	}); err != nil {
		t.Fatal(err)
	}
	removed, err := f.service.Submit(f.ctx, id, input)
	if err != nil || removed.Submission.Status != biz.SubmissionRemoved || len(removed.Queue.SubmissionIDs) != 0 {
		t.Fatalf("replay reinserted a removed submission: %+v, %v", removed, err)
	}
}
