package repository

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// threeTurns runs three completed turns; the first carries attachment r1 and a two-file change item.
func (h *harness) threeTurns() string {
	h.t.Helper()
	id := h.mainSession()
	out, err := h.engine.Submit(h.t.Context(), id, contract.SubmitInput{Input: `{"text":"one","attachments":[{"resource_id":"r1","name":"notes.txt","mime_type":"text/plain","size":3}]}`})
	if err != nil || out.Turn == nil {
		h.t.Fatalf("submit = %+v, %v", out, err)
	}
	h.drain()
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: "change", Kind: agentrun.ItemFileChange, Status: agentrun.ItemCompleted,
		Changes: &[]agentrun.FileEdit{{Path: "a.go", Kind: agentrun.FileUpdate, Diff: "+a"}, {Path: "b.go", Kind: agentrun.FileAdd, Diff: "+b"}},
	}})
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	for _, text := range []string{"two", "three"} {
		h.start(id, text)
		h.mustEmit(id, completed(agentrun.TurnCompleted))
		h.drain()
	}
	return id
}

func TestConversationTranscriptReads(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.threeTurns()
	snapshot, err := h.engine.GetConversation(t.Context(), id, 2)
	if err != nil || len(snapshot.Turns.Turns) != 2 || !snapshot.Turns.HasOlderTurns || snapshot.LastSeq != h.session(id).LastSeq ||
		snapshot.Turns.Turns[0].Turn.Index != 2 || snapshot.Turns.Turns[1].Messages[0].Text != "three" {
		t.Fatalf("snapshot = %+v, %v", snapshot.Turns, err)
	}
	older, err := h.engine.ListTurns(t.Context(), id, 2, 10)
	if err != nil || len(older.Turns) != 1 || older.HasOlderTurns {
		t.Fatalf("older turns = %+v, %v", older, err)
	}
	first := older.Turns[0]
	if len(first.Messages) != 1 || len(first.Messages[0].Attachments) != 1 || first.Messages[0].Attachments[0] != (contract.Attachment{ResourceID: "r1", Name: "notes.txt", MimeType: "text/plain", Size: 3}) {
		t.Fatalf("first turn messages = %+v", first.Messages)
	}
	if len(first.Items) != 1 || first.Items[0].ItemID != "change" {
		t.Fatalf("first turn items = %+v", first.Items)
	}
	nav, err := h.engine.GetTurnNavigation(t.Context(), id, contract.TurnNavigationQuery{BeforeIndex: 3, Limit: 1, IncludeTurns: true})
	if err != nil || nav.Count != 3 || len(nav.Entries) != 1 || nav.Entries[0].Index != 2 || nav.Entries[0].Preview != "two" ||
		!nav.HasEarlier || !nav.HasLater || len(nav.Turns) != 1 {
		t.Fatalf("navigation before 3 = %+v, %v", nav, err)
	}
	around, err := h.engine.GetTurnNavigation(t.Context(), id, contract.TurnNavigationQuery{AroundIndex: 3, Limit: 2})
	if err != nil || len(around.Entries) != 2 || around.Entries[1].Index != 3 || around.HasLater {
		t.Fatalf("navigation around 3 = %+v, %v", around, err)
	}
	if _, err := h.engine.GetTurnNavigation(t.Context(), id, contract.TurnNavigationQuery{BeforeIndex: 2, AfterIndex: 1}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("navigation with two positions = %v", err)
	}
}

func TestResourcesAndChanges(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.threeTurns()
	page, err := h.engine.ListResources(t.Context(), id, 0, 1)
	if err != nil || len(page.Entries) != 2 || page.Entries[0].Change == nil || page.Entries[1].Change.Path != "b.go" || page.NextBefore == 0 {
		t.Fatalf("newest resources = %+v, %v", page, err)
	}
	rest, err := h.engine.ListResources(t.Context(), id, page.NextBefore, 10)
	if err != nil || len(rest.Entries) != 1 || rest.Entries[0].Attachment == nil || rest.Entries[0].Attachment.ResourceID != "r1" || rest.NextBefore != 0 {
		t.Fatalf("older resources = %+v, %v", rest, err)
	}
	change, err := h.engine.ReadChange(t.Context(), id, "change", 1)
	if err != nil || change.Path != "b.go" || change.Diff != "+b" {
		t.Fatalf("read change = %+v, %v", change, err)
	}
	if _, err := h.engine.ReadChange(t.Context(), id, "change", 2); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("read a missing change index = %v", err)
	}
	if _, err := h.engine.ReadChange(t.Context(), id, "missing", 0); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("read a missing item = %v", err)
	}
}

func TestReadUsageScopesToNativeSession(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "a")
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: "ref-1"})
	h.mustEmit(id, &agentrun.Event{
		Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted,
		Usage: &agentrun.Usage{Context: &agentrun.ContextUsage{UsedTokens: 100, Model: "m1"}},
	})
	h.drain()
	h.agents.usage = agentrun.AccountUsage{Plan: "pro", ModelLimits: map[string]int64{"m1": 1000}}
	usage, err := h.engine.ReadUsage(t.Context(), contract.ProviderScripted, id, false)
	if err != nil || usage.Context == nil || usage.Context.UsedTokens != 100 || usage.Context.LimitTokens == nil ||
		*usage.Context.LimitTokens != 1000 || usage.Account.Plan != "pro" {
		t.Fatalf("usage = %+v, %v", usage, err)
	}
	h.agents.mu.Lock()
	scopes := append([]agentrun.UsageScope(nil), h.agents.scopes...)
	h.agents.mu.Unlock()
	if len(scopes) != 1 || scopes[0] != (agentrun.UsageScope{NativeRef: "ref-1", Cwd: "/work"}) {
		t.Fatalf("usage scopes = %+v", scopes)
	}
	h.agents.usageErr = errors.New("quota offline")
	usage, err = h.engine.ReadUsage(t.Context(), contract.ProviderScripted, "", true)
	if err != nil || !usage.Account.Unavailable || usage.Context != nil {
		t.Fatalf("usage without quota = %+v, %v", usage, err)
	}
	if _, err := h.engine.ReadUsage(t.Context(), contract.ProviderClaude, id, false); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("usage of another provider = %v", err)
	}
}

func TestStopBackgroundTasksWithoutProviderSession(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "a")
	h.mustEmit(id, backgroundTask("task-1", agentrun.ItemInProgress))
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	if err := h.engine.StopBackgroundTasks(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	if got, err := h.engine.Get(t.Context(), id); err != nil || got.BackgroundTasks != 1 {
		t.Fatalf("a provider stop must leave the task to the provider's report: %+v, %v", got, err)
	}
	h.exec(`UPDATE session SET active_native_session_id = NULL WHERE id = ?`, id)
	if err := h.engine.StopBackgroundTasks(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	if got, err := h.engine.Get(t.Context(), id); err != nil || got.BackgroundTasks != 0 {
		t.Fatalf("orphaned task not cancelled: %+v, %v", got, err)
	}
}
