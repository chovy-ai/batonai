package conversation

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestScheduleTitleLifecycle(t *testing.T) {
	t.Parallel()
	mgr, repo, rt, pub, _, _ := newTestManager()
	created, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	row := repo.rows[created.ID]
	mgr.ScheduleTitle(t.Context(), created.ID, row.SessionID)
	if len(rt.titleJobs) != 1 {
		t.Fatalf("titleJobs = %d, want 1", len(rt.titleJobs))
	}
	job := rt.titleJobs[0]
	ok, err := job.Eligible(t.Context())
	if err != nil || !ok {
		t.Fatalf("Eligible = %v, %v; want true, nil", ok, err)
	}
	if err := job.Complete(t.Context(), "Generated Title"); err != nil {
		t.Fatalf("Complete: %v", err)
	}
	updated := repo.rows[created.ID]
	if updated.Title != "Generated Title" || updated.TitleState != TitleGenerated {
		t.Fatalf("updated row = %+v", updated)
	}
	if len(pub.events[created.ID]) == 0 {
		t.Fatal("expected conversation.updated event after title generation")
	}

	// Empty title marks failure when still in initial state.
	c2, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	mgr.ScheduleTitle(t.Context(), c2.ID, repo.rows[c2.ID].SessionID)
	if err := rt.titleJobs[1].Complete(t.Context(), ""); err != nil {
		t.Fatalf("Complete empty: %v", err)
	}
	if repo.rows[c2.ID].TitleState != TitleFailed {
		t.Fatalf("TitleState = %q, want %q", repo.rows[c2.ID].TitleState, TitleFailed)
	}
}
