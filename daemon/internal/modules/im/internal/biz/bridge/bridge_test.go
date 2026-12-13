package bridge

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type syncTx struct{}

func (syncTx) InTx(ctx context.Context, fn func(context.Context) error) error     { return fn(ctx) }
func (syncTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }
func (syncTx) AfterCommit(ctx context.Context, fn func(context.Context))          { fn(ctx) }

type syncJobQueue struct {
	ctx  context.Context
	mu   sync.Mutex
	errs []error
}

func (q *syncJobQueue) Enqueue(_ string, fn func(context.Context) error) {
	if err := fn(q.ctx); err != nil {
		q.mu.Lock()
		q.errs = append(q.errs, err)
		q.mu.Unlock()
	}
}

type dedupRow struct {
	token       string
	receivedAt  time.Time
	processedAt *time.Time
}

type memBridgeRepo struct {
	mu           sync.Mutex
	bindings     map[string]bizbot.BindingRecord
	dedup        map[string]dedupRow
	pending      map[string][]PendingMessage
	deliveries   map[string]TurnDelivery
	interactions map[string]InteractionMsg
	prunedBefore *time.Time
}

func newMemBridgeRepo() *memBridgeRepo {
	return &memBridgeRepo{
		bindings:     make(map[string]bizbot.BindingRecord),
		dedup:        make(map[string]dedupRow),
		pending:      make(map[string][]PendingMessage),
		deliveries:   make(map[string]TurnDelivery),
		interactions: make(map[string]InteractionMsg),
	}
}

func (r *memBridgeRepo) CreateBinding(_ context.Context, rec *bizbot.BindingRecord) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.bindings[rec.ID] = *rec
	return nil
}

func (r *memBridgeRepo) GetBinding(_ context.Context, bindingID string) (bizbot.BindingRecord, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bindings[bindingID]
	if !ok {
		return bizbot.BindingRecord{}, contract.ErrBindingNotFound
	}
	return b, nil
}

func (r *memBridgeRepo) GetActiveBindingByRoute(_ context.Context, botID, bindingKey string) (bizbot.BindingRecord, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for k := range r.bindings {
		b := r.bindings[k]
		if b.BotID == botID && b.BindingKey == bindingKey && b.ArchivedAt == nil {
			return b, true, nil
		}
	}
	return bizbot.BindingRecord{}, false, nil
}

func (r *memBridgeRepo) GetBindingBySession(_ context.Context, sessionID string) (bizbot.BindingRecord, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for k := range r.bindings {
		b := r.bindings[k]
		if b.SessionID == sessionID && b.ArchivedAt == nil {
			return b, true, nil
		}
	}
	return bizbot.BindingRecord{}, false, nil
}

func (r *memBridgeRepo) ListActiveBindings(_ context.Context) ([]bizbot.BindingRecord, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []bizbot.BindingRecord
	for k := range r.bindings {
		b := r.bindings[k]
		if b.ArchivedAt == nil {
			out = append(out, b)
		}
	}
	return out, nil
}

func (r *memBridgeRepo) AdvanceBindingDeliveredSeq(_ context.Context, bindingID string, seq int64, updatedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bindings[bindingID]
	if !ok {
		return contract.ErrBindingNotFound
	}
	if seq > b.DeliveredSeq {
		b.DeliveredSeq = seq
		b.UpdatedAt = updatedAt
		r.bindings[bindingID] = b
	}
	return nil
}

func (r *memBridgeRepo) ArchiveBinding(_ context.Context, bindingID string, archivedAt time.Time) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	b, ok := r.bindings[bindingID]
	if !ok || b.ArchivedAt != nil {
		return false, nil
	}
	b.ArchivedAt = &archivedAt
	b.UpdatedAt = archivedAt
	r.bindings[bindingID] = b
	return true, nil
}

func (r *memBridgeRepo) ClaimInboundDedup(_ context.Context, botID, externalMsgID, claimToken string, now, staleBefore time.Time) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	key := botID + "|" + externalMsgID
	row, exists := r.dedup[key]
	if !exists {
		r.dedup[key] = dedupRow{token: claimToken, receivedAt: now}
		return true, nil
	}
	if row.processedAt == nil && !row.receivedAt.After(staleBefore) {
		r.dedup[key] = dedupRow{token: claimToken, receivedAt: now}
		return true, nil
	}
	return false, nil
}

func (r *memBridgeRepo) MarkInboundDedupProcessed(_ context.Context, botID, externalMsgID, claimToken string, processedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	key := botID + "|" + externalMsgID
	row, ok := r.dedup[key]
	if ok && row.token == claimToken {
		row.processedAt = &processedAt
		r.dedup[key] = row
	}
	return nil
}

func (r *memBridgeRepo) ReleaseInboundDedup(_ context.Context, botID, externalMsgID, claimToken string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	key := botID + "|" + externalMsgID
	if row, ok := r.dedup[key]; ok && row.token == claimToken && row.processedAt == nil {
		delete(r.dedup, key)
	}
	return nil
}

func (r *memBridgeRepo) PruneInboundDedup(_ context.Context, before time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.prunedBefore = &before
	for k, v := range r.dedup {
		if v.receivedAt.Before(before) {
			delete(r.dedup, k)
		}
	}
	return nil
}

func (r *memBridgeRepo) CountPendingMessages(_ context.Context, bindingID string) (int64, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	return int64(len(r.pending[bindingID])), nil
}

func (r *memBridgeRepo) EnqueuePendingMessage(_ context.Context, msg *PendingMessage) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.pending[msg.BindingID] = append(r.pending[msg.BindingID], *msg)
	return nil
}

func (r *memBridgeRepo) PeekPendingMessage(_ context.Context, bindingID string) (PendingMessage, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	list := r.pending[bindingID]
	if len(list) == 0 {
		return PendingMessage{}, false, nil
	}
	return list[0], true, nil
}

func (r *memBridgeRepo) DeletePendingMessage(_ context.Context, id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	for k, list := range r.pending {
		for i, m := range list {
			if m.ID == id {
				r.pending[k] = append(list[:i], list[i+1:]...)
				return nil
			}
		}
	}
	return nil
}

func (r *memBridgeRepo) ClearPendingMessages(_ context.Context, bindingID string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	delete(r.pending, bindingID)
	return nil
}

func (r *memBridgeRepo) CreateTurnDelivery(_ context.Context, rec *TurnDelivery) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.deliveries[rec.TurnID] = *rec
	return nil
}

func (r *memBridgeRepo) GetTurnDelivery(_ context.Context, turnID string) (TurnDelivery, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	d, ok := r.deliveries[turnID]
	return d, ok, nil
}

func (r *memBridgeRepo) UpdateTurnDeliveryReply(_ context.Context, turnID, replyRef, phase string, updatedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	d, ok := r.deliveries[turnID]
	if !ok {
		return nil
	}
	d.ReplyMessageRef = replyRef
	d.Phase = phase
	d.UpdatedAt = updatedAt
	r.deliveries[turnID] = d
	return nil
}

func (r *memBridgeRepo) SettleTurnDelivery(_ context.Context, turnID, replyRef string, updatedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	d, ok := r.deliveries[turnID]
	if !ok {
		return nil
	}
	d.ReplyMessageRef = replyRef
	d.Phase = "settled"
	d.UpdatedAt = updatedAt
	r.deliveries[turnID] = d
	return nil
}

func (r *memBridgeRepo) ListUnsettledTurnDeliveries(_ context.Context, bindingID string) ([]TurnDelivery, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []TurnDelivery
	for k := range r.deliveries {
		d := r.deliveries[k]
		if d.BindingID == bindingID && d.Phase != "settled" {
			out = append(out, d)
		}
	}
	return out, nil
}

func (r *memBridgeRepo) CreateInteractionMsg(_ context.Context, rec *InteractionMsg) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.interactions[rec.InteractionID] = *rec
	return nil
}

func (r *memBridgeRepo) GetInteractionMsg(_ context.Context, interactionID string) (InteractionMsg, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	v, ok := r.interactions[interactionID]
	return v, ok, nil
}

func (r *memBridgeRepo) ResolveInteractionMsg(_ context.Context, interactionID string, resolvedAt time.Time) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if v, ok := r.interactions[interactionID]; ok {
		v.ResolvedAt = &resolvedAt
		r.interactions[interactionID] = v
	}
	return nil
}

type fakeBotLookup struct {
	bots           map[string]bizbot.Record
	startedEnabled int
}

func (f *fakeBotLookup) GetBotRecord(_ context.Context, botID string) (bizbot.Record, error) {
	b, ok := f.bots[botID]
	if !ok {
		return bizbot.Record{}, contract.ErrBotNotFound
	}
	return b, nil
}

func (f *fakeBotLookup) StartEnabledBots(_ context.Context) error {
	f.startedEnabled++
	return nil
}

type sentTurn struct {
	sessionID string
	turnID    string
	text      string
}

type answeredInteraction struct {
	sessionID     string
	interactionID string
	status        string
	answerJSON    string
}

type fakeSessionGateway struct {
	mu           sync.Mutex
	sessSeq      int
	turnSeq      int
	sessions     map[string]*SessionInfo
	events       map[string][]SessionEvent
	sent         []sentTurn
	interrupted  []string
	answered     []answeredInteraction
	busySessions map[string]bool
	failSendOnce bool
}

func newFakeSessionGateway() *fakeSessionGateway {
	return &fakeSessionGateway{
		sessions:     make(map[string]*SessionInfo),
		events:       make(map[string][]SessionEvent),
		busySessions: make(map[string]bool),
	}
}

func (g *fakeSessionGateway) EnsureActiveAgent(_ context.Context, _ string) error { return nil }

func (g *fakeSessionGateway) CreateSession(_ context.Context, agentID, _ string, _ bool) (SessionInfo, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.sessSeq++
	id := "sess-" + strconv.Itoa(g.sessSeq)
	info := &SessionInfo{SessionID: id, AgentID: agentID}
	g.sessions[id] = info
	return *info, nil
}

func (g *fakeSessionGateway) GetSession(_ context.Context, _, sessionID string) (SessionInfo, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	info, ok := g.sessions[sessionID]
	if !ok {
		return SessionInfo{}, errors.New("missing session")
	}
	return *info, nil
}

func (g *fakeSessionGateway) Send(_ context.Context, _, sessionID, text string, _ []SessionFileRef) (string, bool, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.failSendOnce {
		g.failSendOnce = false
		return "", false, errors.New("transient send failure")
	}
	if g.busySessions[sessionID] {
		return "", true, nil
	}
	g.turnSeq++
	turnID := "turn-" + strconv.Itoa(g.turnSeq)
	if s := g.sessions[sessionID]; s != nil {
		s.ActiveTurnID = turnID
	}
	g.sent = append(g.sent, sentTurn{sessionID: sessionID, turnID: turnID, text: text})
	return turnID, false, nil
}

func (g *fakeSessionGateway) Interrupt(_ context.Context, _, sessionID, turnID string) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.interrupted = append(g.interrupted, sessionID+":"+turnID)
	if s := g.sessions[sessionID]; s != nil {
		s.ActiveTurnID = ""
	}
	g.busySessions[sessionID] = false
	return nil
}

func (g *fakeSessionGateway) AnswerInteraction(_ context.Context, _, sessionID, interactionID, status, answerJSON string) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.answered = append(g.answered, answeredInteraction{
		sessionID:     sessionID,
		interactionID: interactionID,
		status:        status,
		answerJSON:    answerJSON,
	})
	return nil
}

func (g *fakeSessionGateway) ListEvents(_ context.Context, _, sessionID string, afterSeq int64, _ int32) ([]SessionEvent, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	var out []SessionEvent
	for _, ev := range g.events[sessionID] {
		if ev.Seq > afterSeq {
			out = append(out, ev)
		}
	}
	return out, nil
}

func (g *fakeSessionGateway) appendEvent(t *testing.T, sessionID, turnID, itemID, typ string, payload any) {
	t.Helper()
	g.mu.Lock()
	defer g.mu.Unlock()
	raw, err := json.Marshal(payload)
	if err != nil {
		t.Fatalf("marshal event payload: %v", err)
	}
	nextSeq := int64(len(g.events[sessionID]) + 1)
	g.events[sessionID] = append(g.events[sessionID], SessionEvent{
		Seq:     nextSeq,
		TurnID:  turnID,
		ItemID:  itemID,
		Type:    typ,
		Payload: raw,
	})
}

type fakeRuntimeGateway struct {
	mu        sync.Mutex
	caps      contract.Capabilities
	sent      []OutboundMessage
	edits     []OutboundEdit
	reactions []string
	seq       int
}

func newFakeRuntimeGateway() *fakeRuntimeGateway {
	return &fakeRuntimeGateway{
		caps: contract.Capabilities{
			SupportsThread:      true,
			SupportsEdit:        true,
			SupportsInteractive: true,
			SupportsReaction:    true,
			MaxMessageChars:     20, // small limit to exercise continuation card splitting
			EditMinIntervalMS:   500,
		},
	}
}

func (r *fakeRuntimeGateway) Capabilities(contract.Platform) (contract.Capabilities, bool) {
	return r.caps, true
}

func (r *fakeRuntimeGateway) SendMessage(_ context.Context, _ string, msg *OutboundMessage) (string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.seq++
	r.sent = append(r.sent, *msg)
	return "om_out_" + strconv.Itoa(r.seq), nil
}

func (r *fakeRuntimeGateway) EditMessage(_ context.Context, _ string, edit *OutboundEdit) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.edits = append(r.edits, *edit)
	return nil
}

func (r *fakeRuntimeGateway) AddReaction(_ context.Context, _, msgRef, emoji string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.reactions = append(r.reactions, msgRef+":"+emoji)
	return nil
}

func (r *fakeRuntimeGateway) DownloadMedia(_ context.Context, _ string, _ *MediaRef) (MediaStream, error) {
	return MediaStream{}, errors.New("not used")
}

type noopBridgePublisher struct{}

func (noopBridgePublisher) PublishBindingUpdated(context.Context, *contract.Binding) {}

func newTestBridge(t *testing.T, groupMode contract.GroupTriggerMode) (*Bridge, *memBridgeRepo, *fakeSessionGateway, *fakeRuntimeGateway, *clock.Manual) {
	t.Helper()
	repo := newMemBridgeRepo()
	bots := &fakeBotLookup{
		bots: map[string]bizbot.Record{
			"bot-1": {
				ID:               "bot-1",
				Name:             "Helper",
				Platform:         contract.PlatformFeishu,
				AgentID:          "agent-1",
				GroupTriggerMode: groupMode,
				Enabled:          true,
			},
		},
	}
	sess := newFakeSessionGateway()
	rt := newFakeRuntimeGateway()
	clk := clock.NewManual(time.UnixMilli(1700000000000).UTC())
	ids := idgen.UUIDv7{}
	br := New(repo, bots, sess, nil, rt, &syncJobQueue{ctx: t.Context()}, noopBridgePublisher{}, syncTx{}, clk, ids, slog.New(slog.DiscardHandler))
	return br, repo, sess, rt, clk
}

func TestBridgeSessionIsolationAndGroupTriggerMode(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	br, _, sess, _, _ := newTestBridge(t, contract.GroupTriggerMentionOnly)

	// 1. DM chat creates session 1.
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m1", ChatType: ChatTypeP2P, ChatID: "dm-1", SenderID: "u1", Text: "hello dm",
	}); err != nil {
		t.Fatalf("dm inbound: %v", err)
	}
	// 2. Group without @mention is ignored under mention_only.
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m2", ChatType: ChatTypeGroup, ChatID: "grp-1", SenderID: "u2", Text: "chatter", MentionedBot: false,
	}); err != nil {
		t.Fatalf("group unmentioned: %v", err)
	}
	if len(sess.sent) != 1 {
		t.Fatalf("unmentioned group message should be ignored, got %d turns", len(sess.sent))
	}
	// 3. Group with @mention creates separate session 2.
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m3", ChatType: ChatTypeGroup, ChatID: "grp-1", SenderID: "u2", SenderName: "Alice", Text: "help me", MentionedBot: true,
	}); err != nil {
		t.Fatalf("group mentioned: %v", err)
	}
	// 4. Topic thread in same group creates separate session 3 (binding_key = grp-1:omt-9).
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m4", ChatType: ChatTypeGroup, ChatID: "grp-1", ThreadID: "omt-9", SenderID: "u3", Text: "topic task", MentionedBot: true,
	}); err != nil {
		t.Fatalf("topic inbound: %v", err)
	}
	if len(sess.sent) != 3 {
		t.Fatalf("expected 3 isolated turns, got %d", len(sess.sent))
	}
	if sess.sent[0].sessionID == sess.sent[1].sessionID || sess.sent[1].sessionID == sess.sent[2].sessionID || sess.sent[0].sessionID == sess.sent[2].sessionID {
		t.Fatalf("expected distinct sessions for DM, group, and topic: %+v", sess.sent)
	}
	if sess.sent[1].text != "[Alice] help me" {
		t.Fatalf("expected group sender prefix, got %q", sess.sent[1].text)
	}
}

func TestBridgeTwoPhaseDedupAndStaleTakeover(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	br, repo, sess, _, clk := newTestBridge(t, contract.GroupTriggerAll)

	// First delivery fails transient Send -> claim must be released so retry succeeds!
	sess.failSendOnce = true
	msg := InboundMessage{BotID: "bot-1", ExternalMessageID: "m-dup", ChatType: ChatTypeP2P, ChatID: "dm-1", Text: "ping"}
	if err := br.OnInboundMessage(ctx, &msg); err != nil {
		t.Fatalf("first attempt: %v", err)
	}
	if len(sess.sent) != 0 {
		t.Fatalf("expected 0 sent turns after failed send")
	}
	// Retry after release succeeds and marks processed.
	if err := br.OnInboundMessage(ctx, &msg); err != nil {
		t.Fatalf("retry attempt: %v", err)
	}
	if len(sess.sent) != 1 {
		t.Fatalf("expected 1 sent turn after retry, got %d", len(sess.sent))
	}
	// Duplicate after processed is dropped.
	if err := br.OnInboundMessage(ctx, &msg); err != nil {
		t.Fatalf("duplicate attempt: %v", err)
	}
	if len(sess.sent) != 1 {
		t.Fatalf("duplicate message must not trigger another turn")
	}

	// Simulate an abandoned in-flight claim older than StaleClaimTTL (daemon crash mid-processing).
	staleMsg := InboundMessage{BotID: "bot-1", ExternalMessageID: "m-stale", ChatType: ChatTypeP2P, ChatID: "dm-1", Text: "recover me"}
	repo.dedup["bot-1|m-stale"] = dedupRow{token: "dead-daemon", receivedAt: clk.Now()}
	clk.Advance(StaleClaimTTL + time.Second)
	if err := br.OnInboundMessage(ctx, &staleMsg); err != nil {
		t.Fatalf("stale takeover: %v", err)
	}
	if len(sess.sent) != 2 {
		t.Fatalf("expected stale claim to be taken over and processed, got %d turns", len(sess.sent))
	}
}

func TestBridgeBusyQueueStreamingSplitDesktopIsolationAndInteractions(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	br, _, sess, rt, clk := newTestBridge(t, contract.GroupTriggerAll)

	// Send initial DM message -> starts turn-1 on sess-1.
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m1", ChatType: ChatTypeP2P, ChatID: "dm-1", SenderID: "u1", Text: "first task",
	}); err != nil {
		t.Fatalf("m1: %v", err)
	}
	sessID := sess.sent[0].sessionID
	turn1 := sess.sent[0].turnID

	// Mark session busy and send a second message -> queued in im_pending_message.
	sess.busySessions[sessID] = true
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m2", ChatType: ChatTypeP2P, ChatID: "dm-1", SenderID: "u1", Text: "queued follow-up",
	}); err != nil {
		t.Fatalf("m2 while busy: %v", err)
	}
	if len(sess.sent) != 1 {
		t.Fatalf("busy message must be queued, not sent immediately")
	}

	assertDesktopIsolationAndInteractionCard(ctx, t, br, sess, rt, sessID, turn1)
	assertStreamingSplitAndQueuedDispatch(ctx, t, br, sess, rt, clk, sessID, turn1)
	assertStopAndNewCommands(ctx, t, br, sess, sessID)
}

func assertDesktopIsolationAndInteractionCard(
	ctx context.Context,
	t *testing.T,
	br *Bridge,
	sess *fakeSessionGateway,
	rt *fakeRuntimeGateway,
	sessID string,
	turn1 string,
) {
	t.Helper()
	// Emit a desktop-initiated turn event (turn-desktop not in im_turn_delivery) -> MUST NOT post to IM.
	desktopText := "desktop secret reply"
	sess.appendEvent(t, sessID, "turn-desktop", "item-d", "item.completed", eventItemPayload{
		ID: "item-d", Kind: "assistant_text", Status: "completed", Text: &desktopText,
	})

	// Emit an interaction request on turn-1 -> sends interaction card.
	reqJSON, err := json.Marshal(approvalDetails{Tool: "Bash", Command: "rm -rf /tmp/test", Reason: "Clean temp"})
	if err != nil {
		t.Fatalf("marshal approval details: %v", err)
	}
	sess.appendEvent(t, sessID, turn1, "", "interaction.requested", eventInteractionPayload{
		ID: "inter-1", TurnID: turn1, Kind: "approval", Status: "pending", Request: reqJSON,
	})
	br.OnSessionEvents(ctx, "agent-1", sessID, nil)

	// Verify desktop turn did NOT send a message, and interaction card WAS sent.
	var interCardCount int
	for i := range rt.sent {
		s := &rt.sent[i]
		if strings.Contains(s.Text, "desktop secret reply") {
			t.Fatalf("desktop-initiated turn leaked into IM outbound: %+v", s)
		}
		if s.Kind == MessageKindInteractionCard && s.Interaction != nil && s.Interaction.InteractionID == "inter-1" {
			interCardCount++
		}
	}
	if interCardCount != 1 {
		t.Fatalf("expected 1 interaction card, got %d (sent=%+v)", interCardCount, rt.sent)
	}

	// Cross-chat forgery attempt must fail with ErrActionForbidden.
	if _, err := br.OnInboundAction(ctx, &InboundAction{
		BotID: "bot-1", InteractionID: "inter-1", ActionValue: "approved", ChatID: "evil-other-chat",
	}); !errors.Is(err, contract.ErrActionForbidden) {
		t.Fatalf("expected ErrActionForbidden on cross-chat click, got %v", err)
	}
	// Legitimate chat click answers interaction.
	ack, err := br.OnInboundAction(ctx, &InboundAction{
		BotID: "bot-1", InteractionID: "inter-1", ActionValue: "approved", ChatID: "dm-1",
	})
	if err != nil || ack.UpdatedCard == nil || !ack.UpdatedCard.Resolved {
		t.Fatalf("valid card action failed: ack=%+v err=%v", ack, err)
	}
	if len(sess.answered) != 1 || sess.answered[0].status != "approved" {
		t.Fatalf("expected AnswerInteraction(approved), got %+v", sess.answered)
	}

	// Emit bidirectional interaction.resolved (could also come from Desktop) -> patches interaction card.
	sess.appendEvent(t, sessID, turn1, "", "interaction.resolved", eventInteractionPayload{
		ID: "inter-1", TurnID: turn1, Kind: "approval", Status: "approved", Request: reqJSON,
	})
}

func assertStreamingSplitAndQueuedDispatch(
	ctx context.Context,
	t *testing.T,
	br *Bridge,
	sess *fakeSessionGateway,
	rt *fakeRuntimeGateway,
	clk *clock.Manual,
	sessID string,
	turn1 string,
) {
	t.Helper()
	// Stream >20 runes (MaxMessageChars=20 in test) across deltas and complete turn-1 -> splits into multiple cards AND auto-dispatches queued m2!
	sess.appendEvent(t, sessID, turn1, "item-1", "item.delta", eventDeltaPayload{Field: "text", Text: "12345678901234567890"})
	clk.Advance(time.Second)
	sess.appendEvent(t, sessID, turn1, "item-1", "item.delta", eventDeltaPayload{Field: "text", Text: "ABCDEFGHIJ"})
	sess.appendEvent(t, sessID, turn1, "", "turn.completed", eventTurnPayload{ID: turn1, Status: "completed"})
	sess.busySessions[sessID] = false
	br.OnSessionEvents(ctx, "agent-1", sessID, nil)

	// Verify split card + queued follow-up dispatched as turn-2.
	if len(sess.sent) != 2 || sess.sent[1].text != "queued follow-up" {
		t.Fatalf("expected queued message auto-dispatched after turn-1 completed, got %+v", sess.sent)
	}
	var mdCards []string
	for i := range rt.sent {
		s := &rt.sent[i]
		if s.Kind == MessageKindMarkdownCard && !strings.Contains(s.Title, "Queued") {
			mdCards = append(mdCards, s.Text)
		}
	}
	if len(mdCards) < 2 {
		t.Fatalf("expected long reply split into >=2 continuation cards, got %v", mdCards)
	}
}

func assertStopAndNewCommands(ctx context.Context, t *testing.T, br *Bridge, sess *fakeSessionGateway, sessID string) {
	t.Helper()
	// Verify /stop interrupts active turn and /new archives binding.
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m-stop", ChatType: ChatTypeP2P, ChatID: "dm-1", Text: "/stop",
	}); err != nil {
		t.Fatalf("/stop: %v", err)
	}
	if len(sess.interrupted) != 1 {
		t.Fatalf("expected /stop to interrupt active turn, got %+v", sess.interrupted)
	}
	if err := br.OnInboundMessage(ctx, &InboundMessage{
		BotID: "bot-1", ExternalMessageID: "m-new", ChatType: ChatTypeP2P, ChatID: "dm-1", Text: "/new",
	}); err != nil {
		t.Fatalf("/new: %v", err)
	}
	if _, ok := br.lookupBindingID(sessID); ok {
		t.Fatalf("expected /new to remove archived session from fast-path index")
	}
}
