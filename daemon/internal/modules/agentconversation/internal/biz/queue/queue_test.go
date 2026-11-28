package queue

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
)

type memTx struct{ after []func(context.Context) }

func (t *memTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.after = nil
	if err := fn(ctx); err != nil {
		t.after = nil
		return err
	}
	hooks := t.after
	t.after = nil
	for _, h := range hooks {
		h(ctx)
	}
	return nil
}

func (t *memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }

func (t *memTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type memIDs struct{ seq byte }

func (g *memIDs) New() (uuid.UUID, error) {
	g.seq++
	var id uuid.UUID
	id[15] = g.seq
	return id, nil
}

type memConvRepo struct {
	rows map[string]conversation.Record
	seq  int64
}

func newMemConvRepo() *memConvRepo { return &memConvRepo{rows: make(map[string]conversation.Record)} }

func (r *memConvRepo) GetConversation(_ context.Context, id string) (conversation.Record, error) {
	row, ok := r.rows[id]
	if !ok {
		return conversation.Record{}, contract.ErrNotFound.With("conversation_id", id)
	}
	return row, nil
}

func (r *memConvRepo) ListConversations(context.Context, int64) ([]conversation.Record, error) {
	return nil, nil
}

func (r *memConvRepo) ConversationsWithQueue(context.Context) ([]conversation.Record, error) {
	var out []conversation.Record
	for id := range r.rows {
		row := r.rows[id]
		if row.QueueCount > 0 {
			out = append(out, row)
		}
	}
	return out, nil
}

func (r *memConvRepo) InsertConversation(_ context.Context, id, sessionID string, now int64) error {
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Kind: "main", TitleState: conversation.TitleInitial, CreatedAt: now, UpdatedAt: now}
	return nil
}

func (r *memConvRepo) InsertSideConversation(context.Context, string, string, int64, *conversation.SideCreation) error {
	return nil
}

func (r *memConvRepo) InsertForkConversation(context.Context, string, string, string, string, int64, contract.ForkLineage) error {
	return nil
}

func (r *memConvRepo) InsertImportedConversation(context.Context, string, string, string, string, int64, int64, string) error {
	return nil
}

func (r *memConvRepo) InsertChildConversation(context.Context, string, string, string, string, string, int64) error {
	return nil
}

func (r *memConvRepo) SaveConversation(_ context.Context, row *conversation.Record) error {
	r.rows[row.ID] = *row
	return nil
}

func (r *memConvRepo) DeleteConversation(_ context.Context, id string) error {
	delete(r.rows, id)
	return nil
}

func (r *memConvRepo) NextListSeq(context.Context) (int64, error) { r.seq++; return r.seq, nil }
func (r *memConvRepo) ListSeq(context.Context) (int64, error)     { return r.seq, nil }
func (r *memConvRepo) RecordConversationCreation(context.Context, conversation.CreationReceipt) error {
	return nil
}

func (r *memConvRepo) ConversationCreation(context.Context, string) (conversation.CreationReceipt, bool, error) {
	return conversation.CreationReceipt{}, false, nil
}

func (r *memConvRepo) ChildConversations(context.Context, string) ([]conversation.Record, error) {
	return nil, nil
}

type memSubRepo struct {
	rows map[string]SubmissionRecord
}

func newMemSubRepo() *memSubRepo { return &memSubRepo{rows: make(map[string]SubmissionRecord)} }

func (r *memSubRepo) QueuedSubmissions(_ context.Context, conversationID string) ([]SubmissionRecord, error) {
	var out []SubmissionRecord
	for id := range r.rows {
		row := r.rows[id]
		if row.ConversationID == conversationID && row.Status == contract.SubmissionQueued {
			out = append(out, row)
		}
	}
	slices.SortFunc(out, func(a, b SubmissionRecord) int {
		if a.Position != b.Position {
			if a.Position < b.Position {
				return -1
			}
			return 1
		}
		if a.ID < b.ID {
			return -1
		}
		return 1
	})
	return out, nil
}

func (r *memSubRepo) InsertSubmission(_ context.Context, row *SubmissionRecord) error {
	r.rows[row.ID] = *row
	return nil
}

func (r *memSubRepo) SubmissionForRequest(_ context.Context, conversationID, clientRequestID string) (SubmissionRecord, bool, error) {
	for id := range r.rows {
		row := r.rows[id]
		if row.ConversationID == conversationID && row.ClientRequestID == clientRequestID {
			return row, true, nil
		}
	}
	return SubmissionRecord{}, false, nil
}

func (r *memSubRepo) GetSubmission(_ context.Context, conversationID, id string) (SubmissionRecord, bool, error) {
	row, ok := r.rows[id]
	if !ok || row.ConversationID != conversationID {
		return SubmissionRecord{}, false, nil
	}
	return row, true, nil
}

func (r *memSubRepo) SaveSubmission(_ context.Context, id, status, messageID string) error {
	row := r.rows[id]
	row.Status = status
	row.MessageID = messageID
	r.rows[id] = row
	return nil
}

func (r *memSubRepo) SetQueuedPosition(_ context.Context, conversationID, id string, position int64) error {
	row := r.rows[id]
	if row.ConversationID == conversationID && row.Status == contract.SubmissionQueued {
		row.Position = position
		r.rows[id] = row
	}
	return nil
}

func (r *memSubRepo) SaveQueuedItem(_ context.Context, conversationID, id, item string) error {
	row := r.rows[id]
	if row.ConversationID != conversationID || row.Status != contract.SubmissionQueued {
		return contract.ErrSubmissionNotQueued
	}
	row.Item = item
	r.rows[id] = row
	return nil
}

type memRuntime struct {
	sessions        map[string]conversation.RuntimeSession
	nextSeq         int64
	turnSeq         int
	interruptStops  []bool
	interruptErr    error
	steered         []string
	recovered       []string
	settledCalled   bool
	recoverableList []conversation.RuntimeSession
}

func newMemRuntime() *memRuntime {
	return &memRuntime{sessions: make(map[string]conversation.RuntimeSession)}
}

func (rt *memRuntime) Create(_ context.Context, in *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	sid := "sess-" + in.ConversationID
	s := conversation.RuntimeSession{ID: sid, OwnerID: in.ConversationID, Provider: in.Provider, Cwd: in.Cwd}
	rt.sessions[sid] = s
	return s, nil
}

func (rt *memRuntime) Get(_ context.Context, sessionID string) (conversation.RuntimeSession, error) {
	return rt.sessions[sessionID], nil
}

func (rt *memRuntime) GetMany(context.Context, []string) ([]conversation.RuntimeSession, error) {
	return nil, nil
}

func (rt *memRuntime) ListTurns(context.Context, string, int64, int32) (contract.TurnPage, error) {
	return contract.TurnPage{}, nil
}

func (rt *memRuntime) TurnNavigation(context.Context, string, contract.TurnNavigationQuery) (contract.TurnNavigationPage, error) {
	return contract.TurnNavigationPage{}, nil
}

func (rt *memRuntime) ListEvents(context.Context, string, int64, int32) (contract.EventPage, error) {
	return contract.EventPage{}, nil
}

func (rt *memRuntime) ListResources(context.Context, string, int64, int32) (contract.ResourcePage, error) {
	return contract.ResourcePage{}, nil
}

func (rt *memRuntime) ReadChange(context.Context, string, int64, int32) (contract.WorkspaceChange, error) {
	return contract.WorkspaceChange{}, nil
}

func (rt *memRuntime) ReadUsage(context.Context, contract.Provider, string, bool) (contract.ProviderUsage, error) {
	return contract.ProviderUsage{}, nil
}

func (rt *memRuntime) ReferenceMessages(context.Context, string, string) (contract.ReferenceHistory, error) {
	return contract.ReferenceHistory{}, nil
}

func (rt *memRuntime) Append(_ context.Context, _ string, events []conversation.RuntimeAppendEvent) ([]contract.Event, error) {
	out := make([]contract.Event, 0, len(events))
	for _, ev := range events {
		rt.nextSeq++
		out = append(out, contract.Event{Seq: rt.nextSeq, Type: ev.Type, Payload: ev.Payload})
	}
	return out, nil
}

func (rt *memRuntime) ApplyPermission(context.Context, string, contract.PermissionMode) error {
	return nil
}

func (rt *memRuntime) UpdateSettings(_ context.Context, sid string, _ contract.SettingsPatch) (contract.Settings, contract.SettingsPatch, error) {
	return rt.sessions[sid].Settings, contract.SettingsPatch{}, nil
}
func (rt *memRuntime) SetCwd(context.Context, string, string) (bool, error) { return false, nil }
func (rt *memRuntime) StopBackgroundTasks(context.Context, string) error    { return nil }
func (rt *memRuntime) Delete(context.Context, string) (conversation.Followup, error) {
	return func(context.Context) error { return nil }, nil
}
func (rt *memRuntime) ScheduleTitle(context.Context, *conversation.RuntimeTitleJob) {}

func (rt *memRuntime) Send(_ context.Context, sessionID string, in *RuntimeSendInput) (RuntimeSendResult, error) {
	rt.turnSeq++
	tid := fmt.Sprintf("turn-%d", rt.turnSeq)
	s := rt.sessions[sessionID]
	s.ActiveTurnID = tid
	rt.sessions[sessionID] = s
	turn := contract.Turn{ID: tid, Index: int64(rt.turnSeq), Status: contract.TurnRunning}
	msg := contract.Message{ID: fmt.Sprintf("msg-%d", rt.turnSeq), TurnID: tid, Role: "user", Text: in.Text}
	return RuntimeSendResult{Turn: turn, Message: msg, Followup: func(context.Context) error { return nil }}, nil
}

func (rt *memRuntime) Steer(_ context.Context, _, turnID string, in *RuntimeSteerInput) (contract.Message, error) {
	rt.steered = append(rt.steered, in.Text)
	return contract.Message{ID: "steer-1", TurnID: turnID, Role: "user", Text: in.Text, Steered: true}, nil
}

func (rt *memRuntime) Interrupt(_ context.Context, _, _ string, stopDelegations bool) (conversation.Followup, error) {
	rt.interruptStops = append(rt.interruptStops, stopDelegations)
	return func(context.Context) error { return rt.interruptErr }, nil
}

func (rt *memRuntime) Answer(context.Context, string, string, contract.InteractionStatus, string) (RuntimeAnswerResult, error) {
	return RuntimeAnswerResult{}, nil
}

func (rt *memRuntime) ListRecoverable(context.Context) ([]conversation.RuntimeSession, error) {
	return rt.recoverableList, nil
}

func (rt *memRuntime) Recover(_ context.Context, sessionID string) ([]contract.Event, error) {
	rt.recovered = append(rt.recovered, sessionID)
	s := rt.sessions[sessionID]
	s.ActiveTurnID = ""
	rt.sessions[sessionID] = s
	return nil, nil
}

func (rt *memRuntime) SettleDelegations(context.Context) error {
	rt.settledCalled = true
	return nil
}

type memFiles struct{ retained []string }

func (f *memFiles) Get(_ context.Context, id string) (StoredFile, error) {
	return StoredFile{ID: id, Name: "a.txt", MimeType: "text/plain", Size: 10}, nil
}

func (f *memFiles) Retain(_ context.Context, id, _ string) error {
	f.retained = append(f.retained, id)
	return nil
}
func (f *memFiles) Release(context.Context, string) error { return nil }

type memPublisher struct{}

func (memPublisher) PublishSummaries(context.Context, int64, []contract.Conversation) {}
func (memPublisher) PublishDeleted(context.Context, int64, string)                    {}
func (memPublisher) PublishEvents(context.Context, string, []contract.Event)          {}

type memWaker struct{ wakes []json.RawMessage }

func (w *memWaker) WakeFromPayload(_ *conversation.ChangeUnit, payload json.RawMessage) error {
	w.wakes = append(w.wakes, payload)
	return nil
}

func (w *memWaker) WakeContext(context.Context, string) (string, error) { return "wake-ctx", nil }

type noopProjects struct{}

func (noopProjects) DefaultFolderProject() (contract.FolderProject, error) {
	return contract.FolderProject{ID: "unassigned", Path: "/tmp", Default: true}, nil
}

func (noopProjects) ListFolderProjects(context.Context, contract.FolderProject, time.Time) ([]contract.FolderProject, error) {
	return nil, nil
}

func (noopProjects) ListProviderPermissions(context.Context) ([]contract.ProviderPermission, error) {
	return nil, nil
}

type noopCleaner struct{}

func (noopCleaner) DeleteChildren(context.Context, string) ([]conversation.Followup, error) {
	return nil, nil
}

func newTestQueue() (*SubmissionQueue, *conversation.Manager, *memConvRepo, *memSubRepo, *memRuntime, *memWaker) {
	convRepo := newMemConvRepo()
	subRepo := newMemSubRepo()
	rt := newMemRuntime()
	files := &memFiles{}
	tx := &memTx{}
	clk := clock.NewManual(time.Date(2026, 11, 25, 12, 0, 0, 0, time.UTC))
	mgr := conversation.New(convRepo, rt, memPublisher{}, files, tx, clk, &memIDs{}, slog.New(slog.DiscardHandler))
	q := New(mgr, convRepo, subRepo, rt, files, tx)
	waker := &memWaker{}
	q.SetDelegationWaker(waker)
	mgr.SetCollaborators(noopProjects{}, q, noopCleaner{})
	return q, mgr, convRepo, subRepo, rt, waker
}

func TestSubmitQueueMutationsSteerAndInterrupt(t *testing.T) {
	t.Parallel()
	q, mgr, _, _, rt, _ := newTestQueue()
	conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}

	// First submission starts immediately; second queues.
	first, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"hello"}`, RequestID: "r1"})
	if err != nil || first.Turn == nil || first.Submission.Status != contract.SubmissionAttached {
		t.Fatalf("first submit = %+v, %v", first, err)
	}
	// Replay of r1 is idempotent; different payload rejects.
	replay, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"hello"}`, RequestID: "r1"})
	if err != nil || replay.Submission.ID != first.Submission.ID {
		t.Fatalf("replay = %+v, %v", replay, err)
	}
	if _, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"changed"}`, RequestID: "r1"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("mismatched replay err = %v, want ErrInvalidArgument", err)
	}

	second, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"queued"}`})
	if err != nil || second.Turn != nil || second.Submission.Status != contract.SubmissionQueued {
		t.Fatalf("second submit = %+v, %v", second, err)
	}

	// Steer sends into active turn.
	msg, err := q.Steer(t.Context(), conv.ID, `{"text":"nudge"}`)
	if err != nil || !msg.Steered || len(rt.steered) != 1 {
		t.Fatalf("Steer = %+v, %v", msg, err)
	}

	// User InterruptTurn stops delegations (stopDelegations == true).
	if err := q.InterruptTurn(t.Context(), conv.ID, first.Turn.ID); err != nil {
		t.Fatalf("InterruptTurn: %v", err)
	}
	if len(rt.interruptStops) != 1 || !rt.interruptStops[0] {
		t.Fatalf("interruptStops = %v, want [true]", rt.interruptStops)
	}

	// Queue revision conflict rejects stale mutation; matching revision removes queued item.
	currentQueue, err := q.GetQueue(t.Context(), conv.ID)
	if err != nil {
		t.Fatalf("GetQueue: %v", err)
	}
	if _, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{
		Type: contract.QueueRemove, SubmissionID: second.Submission.ID, Revision: 999,
	}); !errors.Is(err, contract.ErrQueueRevisionMismatch) {
		t.Fatalf("stale revision err = %v, want ErrQueueRevisionMismatch", err)
	}
	updated, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{
		Type: contract.QueueRemove, SubmissionID: second.Submission.ID, Revision: currentQueue.Queue.Revision,
	})
	if err != nil || len(updated.SubmissionIDs) != 0 {
		t.Fatalf("after remove = %+v, %v", updated, err)
	}
}
