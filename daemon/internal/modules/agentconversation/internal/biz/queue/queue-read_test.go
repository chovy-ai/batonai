package queue

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

type queueReaderRuntime struct {
	Runtime
	content   contract.QueueContent
	err       error
	sessionID string
}

func (r *queueReaderRuntime) GetQueue(_ context.Context, sessionID string) (contract.QueueContent, error) {
	r.sessionID = sessionID
	return r.content, r.err
}

func TestGetQueuePreservesRuntimeResult(t *testing.T) {
	t.Parallel()
	for _, failure := range []error{nil, errs.ErrInternal} {
		q, _, repo, runtime, _ := newTestQueue()
		repo.rows["conversation"] = conversation.Record{ID: "conversation", SessionID: "session"}
		reader := &queueReaderRuntime{Runtime: runtime, content: contract.QueueContent{Queue: contract.Queue{Revision: 7}}, err: failure}
		q.runtime = reader
		content, err := q.GetQueue(t.Context(), "conversation")
		if !errors.Is(err, failure) {
			t.Fatalf("queue read error = %v, want %v", err, failure)
		}
		if reader.sessionID != "session" || content.Queue.Revision != 7 {
			t.Fatalf("queue read returned session=%q content=%+v", reader.sessionID, content)
		}
	}
}
