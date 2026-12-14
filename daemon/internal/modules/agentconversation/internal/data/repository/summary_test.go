package repository

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestArchiveRules(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.create("", nil).Conversation.ID
	yes, no := true, false
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Pinned: &yes}); err != nil {
		t.Fatal(err)
	}
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Archived: &yes}); err != nil {
		t.Fatal(err)
	}
	if row := h.session(id); row.Archived != 1 || row.Pinned != 0 {
		t.Fatalf("archive kept the pin: %+v", row)
	}
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Pinned: &yes}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("pin an archived session = %v", err)
	}
	if _, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("x")}); !errors.Is(err, contract.ErrArchived) {
		t.Fatalf("submit to an archived session = %v", err)
	}
	child := h.insertSession(id, id)
	if err := h.engine.UpdateConversation(t.Context(), child, contract.ConversationPatch{Archived: &yes}); !errors.Is(err, contract.ErrDelegationDeleteNotAllowed) {
		t.Fatalf("archive a child = %v", err)
	}
	if err := h.engine.DeleteConversation(t.Context(), child); !errors.Is(err, contract.ErrDelegationDeleteNotAllowed) {
		t.Fatalf("delete a child directly = %v", err)
	}
	// A child of an archived root holds its submission (preparation holds) until unarchive.
	held, err := h.engine.Send(t.Context(), child, &contract.SendInput{Text: "wake", Kind: contract.MessageKindDelegation})
	if err != nil || held.TurnID != "" {
		t.Fatalf("send to a child of an archived root = %+v, %v", held, err)
	}
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Archived: &no}); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if h.agents.sendCount() != 1 || h.agents.lastSend().in.Text != "wake" {
		t.Fatalf("unarchive did not dispatch the held child queue: %d sends", h.agents.sendCount())
	}
}

func TestRenameIsManual(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.create("", nil).Conversation.ID
	title := ""
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Title: &title}); err != nil {
		t.Fatal(err)
	}
	if row := h.session(id); row.TitleState != contract.TitleManual {
		t.Fatalf("title state after an unchanged rename = %q", row.TitleState)
	}
	h.start(id, "hello")
	if row := h.session(id); row.Title != "" {
		t.Fatalf("a manual title was replaced by the initial title: %q", row.Title)
	}
}

func TestTitleGeneration(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	h.agents.title = "Generated"
	id := h.create("", nil).Conversation.ID
	h.start(id, "first question")
	if row := h.session(id); row.Title != "first question" || row.TitleState != contract.TitleInitial {
		t.Fatalf("initial title = %+v", row)
	}
	h.mustEmit(id, completed(agentrun.TurnFailed))
	h.drain()
	if h.agents.titles != 0 {
		t.Fatal("title generated after a failed turn")
	}
	if err := h.engine.ResumeQueue(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	h.start(id, "second")
	h.submit(id, "queued behind")
	// The next turn opens in the same unit as the completion, so no title job runs yet.
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	if h.agents.titles != 0 {
		t.Fatal("title generated while a turn reopened")
	}
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	row := h.session(id)
	if h.agents.titles != 1 || row.Title != "Generated" || row.TitleState != contract.TitleGenerated {
		t.Fatalf("generated title = %+v after %d calls", row, h.agents.titles)
	}
	if !h.hasEvent(id, contract.EventConversationUpdated, `{"title":"Generated"}`) {
		t.Fatal("generated title emitted no conversation.updated")
	}
	if err := h.engine.GenerateTitle(t.Context(), id); err != nil || h.agents.titles != 1 {
		t.Fatalf("a generated title is generated again: %v, %d calls", err, h.agents.titles)
	}
}

func TestTitleFailureAndArchive(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	h.agents.titleErr = errors.New("no title")
	id := h.create("", nil).Conversation.ID
	h.start(id, "question")
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	if row := h.session(id); row.TitleState != contract.TitleFailed || row.Title != "question" {
		t.Fatalf("failed title = %+v", row)
	}
	archived := h.create("", nil).Conversation.ID
	h.start(archived, "question")
	yes := true
	if err := h.engine.UpdateConversation(t.Context(), archived, contract.ConversationPatch{Archived: &yes}); err != nil {
		t.Fatal(err)
	}
	calls := h.agents.titles
	h.mustEmit(archived, completed(agentrun.TurnCompleted))
	h.drain()
	if h.agents.titles != calls || h.session(archived).TitleState != contract.TitleInitial {
		t.Fatal("title generated for an archived session")
	}
}

func TestMarkCompletionReadVerifiesCompletion(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.create("", nil).Conversation.ID
	turnID := h.start(id, "a")
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	seq := h.session(id).CompletionSeq
	if seq == 0 {
		t.Fatal("completion not recorded")
	}
	for _, shown := range []contract.CompletionPosition{
		{TurnID: turnID, Seq: seq + 1}, {TurnID: "other", Seq: seq}, {TurnID: turnID, Seq: seq - 1}, {},
	} {
		if err := h.engine.MarkCompletionRead(t.Context(), id, shown); !errors.Is(err, errs.ErrInvalidArgument) {
			t.Fatalf("mark %+v = %v", shown, err)
		}
	}
	if err := h.engine.MarkCompletionRead(t.Context(), id, contract.CompletionPosition{TurnID: turnID, Seq: seq}); err != nil {
		t.Fatal(err)
	}
	if row := h.session(id); row.ReadCompletionSeq != seq {
		t.Fatalf("read mark = %d, want %d", row.ReadCompletionSeq, seq)
	}
	if types := h.eventTypes(id); types[len(types)-1] != contract.EventSessionUpdated {
		t.Fatalf("mark read emitted %v", types)
	}
	failed := h.start(id, "b")
	h.mustEmit(id, completed(agentrun.TurnFailed))
	h.drain()
	lastSeq := h.session(id).LastSeq
	if err := h.engine.MarkCompletionRead(t.Context(), id, contract.CompletionPosition{TurnID: failed, Seq: lastSeq}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("mark a failed turn read = %v", err)
	}
}

func TestPermissionReachesProviderBeforeStore(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.create("", nil).Conversation.ID
	h.start(id, "a")
	mode := string(contract.PermissionModeAuto)
	if err := h.engine.UpdateSettings(t.Context(), id, contract.SettingsPatch{PermissionMode: &mode}); err != nil {
		t.Fatal(err)
	}
	h.agents.mu.Lock()
	modes := append([]call(nil), h.agents.modes...)
	h.agents.mu.Unlock()
	if len(modes) != 1 || modes[0].in.Text != mode || modes[0].inTx {
		t.Fatalf("permission calls = %+v", modes)
	}
	if row := h.session(id); row.PermissionMode != mode {
		t.Fatalf("stored permission = %q", row.PermissionMode)
	}
	bad := "root"
	if err := h.engine.UpdateSettings(t.Context(), id, contract.SettingsPatch{PermissionMode: &bad}); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("invalid permission = %v", err)
	}
	// SaveProviderPermission applies only to an idle session of the same provider.
	full := contract.ProviderPermission{Provider: contract.ProviderScripted, Mode: contract.PermissionModeFullAccess}
	if err := h.engine.SaveProviderPermission(t.Context(), id, full); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("permission on a running session = %v", err)
	}
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	if err := h.engine.SaveProviderPermission(t.Context(), id, full); err != nil {
		t.Fatal(err)
	}
	page, err := h.engine.ListConversations(t.Context(), contract.ListQuery{Segment: contract.SegmentRecent})
	if err != nil || len(page.ProviderPermissions) != 1 || page.ProviderPermissions[0] != full {
		t.Fatalf("provider permissions = %+v, %v", page.ProviderPermissions, err)
	}
	if row := h.session(id); row.PermissionMode != string(contract.PermissionModeFullAccess) {
		t.Fatalf("applied permission = %q", row.PermissionMode)
	}
	if err := h.engine.SaveProviderPermission(t.Context(), "", contract.ProviderPermission{Provider: "x", Mode: "auto"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("unregistered provider = %v", err)
	}
}

func TestCompactionReceiptAndUnavailability(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.create("", nil).Conversation.ID
	if _, err := h.engine.CompactConversation(t.Context(), id, "c-1"); !errors.Is(err, contract.ErrCompactionUnavailable) {
		t.Fatalf("compact without native history = %v", err)
	}
	h.start(id, "a")
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: "ref"})
	if _, err := h.engine.CompactConversation(t.Context(), id, "c-1"); !errors.Is(err, contract.ErrCompactionUnavailable) {
		t.Fatalf("compact while running = %v", err)
	}
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	sentAt := h.session(id).LastTurnSentAt
	turnID, err := h.engine.CompactConversation(t.Context(), id, "c-1")
	if err != nil || turnID == "" {
		t.Fatalf("compact = %q, %v", turnID, err)
	}
	again, err := h.engine.CompactConversation(t.Context(), id, "c-1")
	if err != nil || again != turnID {
		t.Fatalf("repeated compact = %q, %v", again, err)
	}
	h.drain()
	sent := h.agents.lastSend()
	if !sent.in.Compact || sent.in.Text != "/compact" || h.agents.sendCount() != 2 {
		t.Fatalf("compaction send = %+v (%d sends)", sent, h.agents.sendCount())
	}
	if row := h.session(id); row.LastTurnSentAt != sentAt {
		t.Fatal("compaction bumped last_turn_sent_at")
	}
	messages, err := h.engine.ReadTurnMessages(t.Context(), id, turnID)
	if err != nil || len(messages) != 0 {
		t.Fatalf("compaction messages = %+v, %v", messages, err)
	}
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	yes := true
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Archived: &yes}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.engine.CompactConversation(t.Context(), id, "c-2"); !errors.Is(err, contract.ErrArchived) {
		t.Fatalf("compact an archived session = %v", err)
	}
	if _, err := h.engine.CompactConversation(t.Context(), id, ""); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("compact without a request ID = %v", err)
	}
}

func (h *harness) hasEvent(id, typ, payload string) bool {
	h.t.Helper()
	page, err := h.engine.ListEvents(context.WithoutCancel(h.t.Context()), id, 0, 0)
	if err != nil {
		h.t.Fatal(err)
	}
	for _, ev := range page.Events {
		if ev.Type == typ && string(ev.Payload) == payload {
			return true
		}
	}
	return false
}
