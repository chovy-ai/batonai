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

func TestDevBuildCompactionPersistsOneMaintenanceTurn(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, `{
	  "version":1,
	  "runtime":{"available":true,"version":"fixture"},
	  "start":{"native_ref":"fixture"},
	  "turns":[
	    {"match":{"text_contains":"previous prompt"},"steps":[{"emit":"turn.started","turn_ref":"one"},{"emit":"turn.completed","status":"completed"}]},
	    {"match":{"text_contains":"/compact"},"steps":[{"emit":"turn.started","turn_ref":"compact"},{"emit":"item.completed","item":{"item_id":"summary","kind":"compaction","status":"completed"}},{"emit":"turn.completed","status":"completed"}]}
	  ]
	}`)
	id := f.create(t)
	if _, err := f.service.CompactConversation(f.ctx, id, "compact"); !errors.Is(err, biz.ErrCompactionUnavailable) {
		t.Fatalf("compact without a native session: %v", err)
	}
	client := f.subscribe(t, id)
	first := f.submit(t, id, `{"text":"previous prompt"}`)
	_ = f.wait(t, id, client, func(view *biz.Snapshot) bool {
		return view.Conversation.Completion != nil && view.Conversation.Completion.TurnID == first.Turn.ID
	})
	turnID, err := f.service.CompactConversation(f.ctx, id, "compact")
	if err != nil || turnID == "" {
		t.Fatalf("compact a saved session: %q, %v", turnID, err)
	}
	finished := f.wait(t, id, client, func(view *biz.Snapshot) bool {
		return view.Conversation.Completion != nil && view.Conversation.Completion.TurnID == turnID
	})
	if len(finished.Turns.Turns) != 2 || finished.Turns.Turns[1].Turn.Status != agentrun.TurnCompleted ||
		len(finished.Turns.Turns[1].Messages) != 0 || finished.Conversation.LastMessagePreview != "previous prompt" {
		t.Fatalf("compact changed authored messages: %+v", finished)
	}
	again, err := f.service.CompactConversation(f.ctx, id, "compact")
	if err != nil || again != turnID {
		t.Fatalf("compaction returned a new turn on replay: %q, %v", again, err)
	}
}
