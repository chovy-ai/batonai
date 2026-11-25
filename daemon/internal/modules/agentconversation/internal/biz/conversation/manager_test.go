package conversation

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestManagerLifecycleAndIdempotency(t *testing.T) {
	t.Parallel()
	mgr, repo, rt, pub, files, cleaner := newTestManager()

	// Create with receipt is idempotent and rejects mismatched payload.
	in := &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo", RequestID: "create-1"}
	first, err := mgr.CreateConversation(t.Context(), in)
	if err != nil {
		t.Fatalf("CreateConversation: %v", err)
	}
	again, err := mgr.CreateConversation(t.Context(), in)
	if err != nil || again.ID != first.ID {
		t.Fatalf("replayed CreateConversation = %+v, %v", again, err)
	}
	if _, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderClaude, Cwd: "/repo", RequestID: "create-1",
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("mismatched receipt err = %v, want ErrInvalidArgument", err)
	}

	// UpdateConversation renames manually and sets pinned/archived.
	title := "My Title"
	pinned := true
	if err := mgr.UpdateConversation(t.Context(), first.ID, contract.ConversationPatch{Title: &title, Pinned: &pinned}); err != nil {
		t.Fatalf("UpdateConversation: %v", err)
	}
	if repo.rows[first.ID].Title != title || repo.rows[first.ID].TitleState != TitleManual || !repo.rows[first.ID].Pinned {
		t.Fatalf("updated row = %+v", repo.rows[first.ID])
	}

	// SetDirectory respects lock error.
	rt.cwdLocked = true
	if err := mgr.SetDirectory(t.Context(), first.ID, "/other"); !errors.Is(err, contract.ErrDirectoryLocked) {
		t.Fatalf("locked SetDirectory err = %v, want ErrDirectoryLocked", err)
	}
	rt.cwdLocked = false
	if err := mgr.SetDirectory(t.Context(), first.ID, "/other"); err != nil {
		t.Fatalf("SetDirectory: %v", err)
	}

	// MarkCompletionRead advances read cursor only on matching turn and higher seq.
	row := repo.rows[first.ID]
	row.CompletedTurnID, row.CompletionSeq = "turn-1", 5
	repo.rows[first.ID] = row
	if err := mgr.MarkCompletionRead(t.Context(), first.ID, contract.CompletionPosition{TurnID: "turn-1", Seq: 5}); err != nil {
		t.Fatalf("MarkCompletionRead: %v", err)
	}
	if repo.rows[first.ID].ReadCompletionSeq != 5 {
		t.Fatalf("ReadCompletionSeq = %d, want 5", repo.rows[first.ID].ReadCompletionSeq)
	}

	// DeleteConversation cascades children, releases files, deletes session, and publishes deletion.
	if err := mgr.DeleteConversation(t.Context(), first.ID); err != nil {
		t.Fatalf("DeleteConversation: %v", err)
	}
	if len(cleaner.cleaned) != 1 || cleaner.cleaned[0] != first.ID {
		t.Fatalf("cleaned children = %v", cleaner.cleaned)
	}
	if len(files.released) != 1 || files.released[0] != first.ID {
		t.Fatalf("released files = %v", files.released)
	}
	if len(pub.deleted) != 1 || pub.deleted[0] != first.ID {
		t.Fatalf("published deleted = %v", pub.deleted)
	}
	if _, err := mgr.GetConversation(t.Context(), first.ID, 10); !errors.Is(err, contract.ErrNotFound) {
		t.Fatalf("GetConversation after delete err = %v, want ErrNotFound", err)
	}
}
