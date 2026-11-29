package queue

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

func TestPreparationUsesSuppliedSessionWithoutWriting(t *testing.T) {
	t.Parallel()
	q, _, repo, submissions, runtime, _ := newTestQueue()
	row := conversation.Record{ID: "conversation", SessionID: "session"}
	session := conversation.RuntimeSession{Instructions: "current instructions"}
	item := contract.SubmitItem{Text: "wake", Kind: contract.KindDelegation, ChildConversationID: "child"}
	input, err := q.prepareTurn(t.Context(), &row, &session, &item)
	if err != nil {
		t.Fatal(err)
	}
	if input.Launch.BaseInstructions != session.Instructions || !input.Launch.EnableDelegation || input.Context != "wake-ctx" || !input.ObserveWorkspace {
		t.Fatalf("prepared input = %+v", input)
	}
	if len(repo.rows) != 0 || len(submissions.rows) != 0 || len(runtime.sessions) != 0 || runtime.nextSeq != 0 {
		t.Fatal("preparation wrote conversation, submission, session or event state")
	}
	row.ParentConversationID = "parent"
	input, err = q.prepareTurn(t.Context(), &row, &session, &item)
	if err != nil || input.Launch.EnableDelegation {
		t.Fatalf("child preparation = %+v, %v", input, err)
	}
}
