package agentrunimpl

import (
	"context"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
)

type queueFiles struct {
	filestore.Service
	retained []filestore.Owner
	released []filestore.Owner
}

func (*queueFiles) Get(_ context.Context, id string) (filestore.File, error) {
	return filestore.File{ID: id, Name: "image", MimeType: "image/png", Size: 10}, nil
}

func (f *queueFiles) Retain(_ context.Context, _ string, owner filestore.Owner) error {
	f.retained = append(f.retained, owner)
	return nil
}

func (f *queueFiles) Release(_ context.Context, owner filestore.Owner) error {
	f.released = append(f.released, owner)
	return nil
}

func TestQueuedFilesBelongToSessionUntilDeletion(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	files := &queueFiles{}
	f.s.files = files
	queued, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"files":[{"file_id":"image"}]}`), Deferred: true})
	if err != nil {
		t.Fatal(err)
	}
	replaced, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueReplace, Revision: queued.Queue.Revision, SubmissionID: queued.Submission.ID, Item: `{"text":"replacement","files":[{"file_id":"other"}]}`})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.TakeQueued(t.Context(), f.session.ID, queued.Submission.ID, replaced.Queue.Revision); err != nil {
		t.Fatal(err)
	}
	if len(files.retained) != 2 || len(files.released) != 0 {
		t.Fatalf("retained=%v released=%v", files.retained, files.released)
	}
	for _, owner := range files.retained {
		if owner.Kind != "session" || owner.ID != f.session.ID {
			t.Fatalf("file owner=%+v", owner)
		}
	}
	if _, err := f.s.Delete(t.Context(), f.session.ID); err != nil {
		t.Fatal(err)
	}
	if len(files.released) != 1 || files.released[0].Kind != "session" {
		t.Fatalf("released=%v", files.released)
	}
	if _, err := f.s.queries(t.Context()).GetQueue(t.Context(), f.session.ID); !isMissing(err) {
		t.Fatalf("queue survived session=%v", err)
	}
	if _, err := f.s.queries(t.Context()).GetSubmission(t.Context(), db.GetSubmissionParams{SessionID: f.session.ID, ID: queued.Submission.ID}); !isMissing(err) {
		t.Fatalf("submission survived session=%v", err)
	}
}
