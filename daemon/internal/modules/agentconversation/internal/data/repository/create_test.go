package repository

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (h *harness) create(requestID string, first *string) contract.CreateResult {
	h.t.Helper()
	out, err := h.engine.CreateConversation(h.t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, RequestID: requestID, First: first,
	})
	if err != nil {
		h.t.Fatal(err)
	}
	return out
}

func TestCreateConversationReceipt(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	model := "m1"
	first, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, RequestID: "create-1", Settings: contract.SettingsPatch{Model: &model},
	})
	if err != nil {
		t.Fatal(err)
	}
	row := h.session(first.Conversation.ID)
	if row.Cwd != testWorkspace || row.Model.String != "m1" || row.PermissionMode != string(contract.PermissionModeDefault) ||
		row.LastTurnSentAt != row.CreatedAt || first.Submit != nil || first.Conversation.Status != contract.StatusIdle {
		t.Fatalf("created session = %+v, result %+v", row, first)
	}
	again, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, RequestID: "create-1", Settings: contract.SettingsPatch{Model: &model},
	})
	if err != nil || again.Conversation.ID != first.Conversation.ID {
		t.Fatalf("repeated create = %+v, %v", again, err)
	}
	if _, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, RequestID: "create-1",
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("same request ID with other content = %v", err)
	}
	if _, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{Provider: "unknown"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("unregistered provider = %v", err)
	}
	bad := "bad"
	if _, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, Settings: contract.SettingsPatch{PermissionMode: &bad},
	}); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("invalid permission = %v", err)
	}
	summaries := 0
	for _, push := range h.hub.all() {
		if push.topic == contract.TopicConversations {
			summaries++
		}
	}
	if summaries != 1 {
		t.Fatalf("summary pushes = %d, want 1 (the replay pushes nothing)", summaries)
	}
}

func TestCreateConversationWithFirstMessage(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	text := item("first message")
	out := h.create("create-first", &text)
	if out.Submit == nil || out.Submit.Turn == nil || out.Submit.Submission.RequestID != "create-first" {
		t.Fatalf("create result = %+v", out)
	}
	if out.Conversation.Title != "first message" || out.Conversation.Status != contract.StatusRunning {
		t.Fatalf("summary = %+v", out.Conversation)
	}
	if h.agents.sendCount() != 0 {
		t.Fatal("first turn sent before commit")
	}
	h.drain()
	if sent := h.agents.lastSend(); sent.in.Text != "first message" || sent.inTx {
		t.Fatalf("first send = %+v", sent)
	}
	again := h.create("create-first", &text)
	if again.Conversation.ID != out.Conversation.ID || again.Submit == nil ||
		again.Submit.Submission.ID != out.Submit.Submission.ID || again.Submit.Turn != nil {
		t.Fatalf("replayed create = %+v", again)
	}
	other := item("other")
	if _, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, RequestID: "create-first", First: &other,
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("other first message under the same request ID = %v", err)
	}
	invalid := `{"text":""}`
	if _, err := h.engine.CreateConversation(t.Context(), &contract.CreateInput{
		Provider: contract.ProviderScripted, First: &invalid,
	}); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("invalid first message = %v", err)
	}
}

func TestCreationHookDecidesAgent(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	h.engine.RegisterCreation(func(_ context.Context, in contract.CreationInput) (contract.CreationResult, error) {
		if in.Kind == contract.KindMain {
			return contract.CreationResult{AgentID: "router", Home: "/home/router"}, nil
		}
		return contract.CreationResult{AgentID: in.AgentID}, nil
	})
	out := h.create("", nil)
	if out.Conversation.AgentID != "router" || h.session(out.Conversation.ID).AgentID.String != "router" {
		t.Fatalf("created agent = %+v", out.Conversation)
	}
	h.start(out.Conversation.ID, "hi")
	native, err := h.q().GetNativeSession(t.Context(), h.session(out.Conversation.ID).ActiveNativeSessionID.String)
	if err != nil || native.Home.String != "/home/router" {
		t.Fatalf("native session home = %+v, %v", native, err)
	}
}

func TestListSegmentsAndSearch(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	var ids []string
	for range 5 {
		ids = append(ids, h.create("", nil).Conversation.ID)
		h.clock.Advance(time.Second)
	}
	titles := []string{"Alpha plan", "beta", "ALPHA review", "gamma", "alphabet"}
	for i, id := range ids {
		if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Title: &titles[i]}); err != nil {
			t.Fatal(err)
		}
	}
	yes := true
	if err := h.engine.UpdateConversation(t.Context(), ids[1], contract.ConversationPatch{Pinned: &yes}); err != nil {
		t.Fatal(err)
	}
	if err := h.engine.UpdateConversation(t.Context(), ids[3], contract.ConversationPatch{Archived: &yes}); err != nil {
		t.Fatal(err)
	}
	recent := h.listAll(contract.SegmentRecent, 2)
	if want := []string{ids[4], ids[2], ids[0]}; !slices.Equal(recent, want) {
		t.Fatalf("recent = %v, want %v", recent, want)
	}
	if got := h.listAll(contract.SegmentPinned, 2); !slices.Equal(got, []string{ids[1]}) {
		t.Fatalf("pinned = %v", got)
	}
	if got := h.listAll(contract.SegmentArchived, 2); !slices.Equal(got, []string{ids[3]}) {
		t.Fatalf("archived = %v", got)
	}
	page, err := h.engine.ListConversations(t.Context(), contract.ListQuery{Segment: contract.SegmentRecent, Limit: 2})
	if err != nil || len(page.Conversations) != 2 || page.NextCursor == "" || page.ProviderPermissions == nil {
		t.Fatalf("first page = %+v, %v", page, err)
	}
	if _, err := h.engine.ListConversations(t.Context(), contract.ListQuery{Segment: contract.SegmentPinned, Cursor: page.NextCursor}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("cursor of another segment = %v", err)
	}
	if _, err := h.engine.ListConversations(t.Context(), contract.ListQuery{Segment: "other"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("unknown segment = %v", err)
	}
	if found, want := h.searchAll("alpha", 1), []string{ids[4], ids[2], ids[0]}; !slices.Equal(found, want) {
		t.Fatalf("search = %v, want %v", found, want)
	}
	child := h.insertSession(ids[0], ids[0])
	if got := h.listAll(contract.SegmentRecent, 10); slices.Contains(got, child) {
		t.Fatal("child session listed")
	}
}

// listAll reads every page of a segment.
func (h *harness) listAll(segment string, limit int32) []string {
	h.t.Helper()
	var out []string
	cursor := ""
	for {
		page, err := h.engine.ListConversations(h.t.Context(), contract.ListQuery{Segment: segment, Cursor: cursor, Limit: limit})
		if err != nil {
			h.t.Fatal(err)
		}
		for i := range page.Conversations {
			out = append(out, page.Conversations[i].ID)
		}
		if cursor = page.NextCursor; cursor == "" {
			return out
		}
	}
}

// searchAll reads every page of a search.
func (h *harness) searchAll(query string, limit int32) []string {
	h.t.Helper()
	var out []string
	cursor := ""
	for {
		page, err := h.engine.SearchConversations(h.t.Context(), contract.SearchQuery{Query: query, Cursor: cursor, Limit: limit})
		if err != nil {
			h.t.Fatal(err)
		}
		for i := range page.Conversations {
			out = append(out, page.Conversations[i].ID)
		}
		if cursor = page.NextCursor; cursor == "" {
			return out
		}
	}
}

func TestListOrdersBySendTime(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	older := h.create("", nil).Conversation.ID
	h.clock.Advance(time.Second)
	newer := h.create("", nil).Conversation.ID
	h.clock.Advance(time.Second)
	h.start(older, "wake up")
	if got := h.listAll(contract.SegmentRecent, 10); !slices.Equal(got, []string{older, newer}) {
		t.Fatalf("recent after a send = %v", got)
	}
	h.mustEmit(older, completed(agentrun.TurnCompleted))
	h.drain()
	page, err := h.engine.ListConversations(t.Context(), contract.ListQuery{Segment: contract.SegmentRecent})
	if err != nil {
		t.Fatal(err)
	}
	summary := page.Conversations[0]
	if summary.Completion == nil || summary.Completion.Seq != h.session(older).CompletionSeq || summary.Status != contract.StatusIdle {
		t.Fatalf("summary after completion = %+v", summary)
	}
}
