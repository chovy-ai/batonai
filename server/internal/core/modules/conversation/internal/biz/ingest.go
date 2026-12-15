package biz

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

type rawEventPayload struct {
	Item  json.RawMessage `json:"item,omitempty"`
	Delta *rawDelta       `json:"delta,omitempty"`
}

type rawItem struct {
	ItemID   string  `json:"item_id"`
	LegacyID string  `json:"id"`
	Text     *string `json:"text,omitempty"`
	Output   string  `json:"output,omitempty"`
}

func (i *rawItem) itemID() string {
	if i.ItemID != "" {
		return i.ItemID
	}
	return i.LegacyID
}

type rawDelta struct {
	ItemID   string `json:"item_id"`
	LegacyID string `json:"id"`
	Field    string `json:"field"`
	Text     string `json:"text"`
}

func (d *rawDelta) itemID() string {
	if d.ItemID != "" {
		return d.ItemID
	}
	return d.LegacyID
}

// HandleHello computes per-session Resume cursors for an executor instance and repairs Redis cursor
// regressions when the executor's first_held_seq is ahead of acked + 1 (§6.2).
func (m *Manager) HandleHello(ctx context.Context, sandboxID, instanceID string, floors []contract.SessionFloor) ([]contract.SessionCursor, error) {
	sessions, err := m.store.ListSessionsBySandbox(ctx, sandboxID)
	if err != nil {
		return nil, fmt.Errorf("list sandbox sessions for hello: %w", err)
	}
	floorByID := make(map[string]int64, len(floors))
	for _, f := range floors {
		floorByID[f.ConversationID] = f.FirstHeldSeq
	}

	cursors := make([]contract.SessionCursor, 0, len(sessions))
	for i := range sessions {
		sess := &sessions[i]
		acked := m.effectiveAckedSeq(ctx, sess, instanceID)
		if firstHeld, ok := floorByID[sess.ID]; ok && firstHeld > acked+1 {
			// Redis lost ephemeral acked seqs between PG commit and firstHeld; advance floor (§6.2).
			acked = firstHeld - 1
			if m.stream != nil {
				if err := m.stream.AdvanceCursorFloor(ctx, sess.ID, instanceID, acked); err != nil {
					m.logger.WarnContext(ctx, "advance redis cursor floor failed", "conversation_id", sess.ID, "error", err)
				}
			}
			if err := m.store.AdvanceReportCursor(ctx, sess.ID, instanceID, acked); err != nil {
				m.logger.WarnContext(ctx, "advance pg cursor floor failed", "conversation_id", sess.ID, "error", err)
			}
		}
		cursors = append(cursors, contract.SessionCursor{
			ConversationID: sess.ID,
			AckedSeq:       acked,
		})
	}
	return cursors, nil
}

// HandleEvents ingests one Events frame per conversation in order, splitting each slice into
// contiguous Redis in-progress segments and PostgreSQL durable segments (§7.3).
func (m *Manager) HandleEvents(ctx context.Context, sandboxID, instanceID string, sessions []contract.SessionEvents) ([]contract.SessionCursor, error) {
	cursors := make([]contract.SessionCursor, 0, len(sessions))
	for i := range sessions {
		cur := m.ingestSessionBatch(ctx, sandboxID, instanceID, &sessions[i])
		cursors = append(cursors, cur)
	}
	return cursors, nil
}

// RecoverExecutorRestart settles all sessions on sandboxID whose running turn belongs to an older
// executor instance (§7.6).
func (m *Manager) RecoverExecutorRestart(ctx context.Context, sandboxID, newInstanceID string) error {
	sessions, err := m.store.ListSessionsBySandbox(ctx, sandboxID)
	if err != nil {
		return fmt.Errorf("list sandbox sessions for recovery: %w", err)
	}
	now := m.clock.Now().UTC()
	for i := range sessions {
		sess := &sessions[i]
		flushed := m.readInProgressTurnItems(ctx, sess.ID)
		lastSeq, recovered, itemIDs, recErr := m.store.RecoverSessionAfterRestart(ctx, sess.ID, newInstanceID, flushed, now)
		if recErr != nil {
			m.logger.ErrorContext(ctx, "recover session after executor restart failed", "conversation_id", sess.ID, "error", recErr)
			continue
		}
		if recovered {
			if m.stream != nil && len(itemIDs) > 0 {
				if delErr := m.stream.DeleteItems(ctx, sess.ID, itemIDs); delErr != nil {
					m.logger.WarnContext(ctx, "delete flushed redis items failed", "conversation_id", sess.ID, "error", delErr)
				}
			}
			m.publishHint(ctx, sess.WorkspaceID, sess.ID, lastSeq)
		}
	}
	return nil
}

type eventSegment struct {
	progress bool
	firstSeq int64
	events   []contract.ExecutionEvent
}

func (m *Manager) ingestSessionBatch(ctx context.Context, sandboxID, instanceID string, batch *contract.SessionEvents) contract.SessionCursor {
	sess, err := m.store.GetSession(ctx, batch.ConversationID)
	if err != nil || sess.SandboxID != sandboxID {
		// Unknown or unauthorized conversation: ack to prevent infinite retry loops.
		return contract.SessionCursor{
			ConversationID: batch.ConversationID,
			AckedSeq:       batch.FirstSeq + int64(len(batch.Events)) - 1,
		}
	}

	acked := m.effectiveAckedSeq(ctx, &sess, instanceID)
	if len(batch.Events) == 0 {
		return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: acked}
	}
	lastInBatch := batch.FirstSeq + int64(len(batch.Events)) - 1
	if lastInBatch <= acked {
		// Entire batch already acknowledged (duplicate retry).
		return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: acked}
	}
	if batch.FirstSeq > acked+1 {
		// Sequence gap: reject this conversation's segment so sandbox resends from acked + 1 (§6.2).
		return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: acked, Rejected: true}
	}

	// Trim any prefix already acknowledged.
	startIdx := 0
	if batch.FirstSeq <= acked {
		startIdx = int(acked + 1 - batch.FirstSeq)
	}
	segments := splitEventSegments(batch.FirstSeq+int64(startIdx), batch.Events[startIdx:])

	for _, seg := range segments {
		if seg.progress {
			nextAcked, rejected, ok := m.applyProgressSegment(ctx, &sess, instanceID, acked, &seg)
			if rejected {
				return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: nextAcked, Rejected: true}
			}
			if !ok {
				return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: acked}
			}
			acked = nextAcked
			continue
		}
		nextAcked, rejected, ok := m.applyDurableSegment(ctx, &sess, instanceID, acked, &seg)
		if rejected {
			return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: nextAcked, Rejected: true}
		}
		if !ok {
			return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: acked}
		}
		acked = nextAcked
	}

	return contract.SessionCursor{ConversationID: sess.ID, AckedSeq: acked}
}

func (m *Manager) applyProgressSegment(
	ctx context.Context,
	sess *contract.Conversation,
	instanceID string,
	currentAcked int64,
	seg *eventSegment,
) (newAcked int64, rejected bool, ok bool) {
	if m.stream == nil {
		return seg.firstSeq + int64(len(seg.events)) - 1, false, true
	}
	inputs := make([]ProgressApplyInput, 0, len(seg.events))
	for i, ev := range seg.events {
		inputs = append(inputs, parseProgressInput(seg.firstSeq+int64(i), ev))
	}
	res, err := m.stream.ApplyProgressSegment(ctx, sess.ID, instanceID, currentAcked, inputs)
	if err != nil {
		m.logger.WarnContext(ctx, "apply progress segment in redis failed", "conversation_id", sess.ID, "error", err)
		return currentAcked, false, false
	}
	if res.Rejected {
		return res.AckedSeq, true, false
	}
	if m.pusher != nil {
		for _, p := range res.Pushes {
			if pushErr := m.pusher.PublishDelta(ctx, &PushDelta{
				WorkspaceID:    sess.WorkspaceID,
				ConversationID: sess.ID,
				ItemID:         p.ItemID,
				Op:             p.Op,
				Field:          p.Field,
				Content:        p.Content,
				Offset:         p.Offset,
				ItemJSON:       p.ItemJSON,
			}); pushErr != nil {
				m.logger.DebugContext(ctx, "publish delta push failed", "conversation_id", sess.ID, "error", pushErr)
			}
		}
	}
	return res.AckedSeq, false, true
}

func (m *Manager) applyDurableSegment(
	ctx context.Context,
	sess *contract.Conversation,
	instanceID string,
	currentAcked int64,
	seg *eventSegment,
) (newAcked int64, rejected bool, ok bool) {
	var flushed map[string]InProgressItem
	if needsItemFlush(seg.events) {
		flushed = m.readInProgressTurnItems(ctx, sess.ID)
	}
	nextTurnID, err := m.ids.NewID()
	if err != nil {
		m.logger.ErrorContext(ctx, "generate next turn id failed", "error", err)
		return currentAcked, false, false
	}
	res, err := m.store.ApplyDurableSegment(ctx, sess.ID, instanceID, seg.firstSeq, currentAcked, seg.events, flushed, nextTurnID, m.clock.Now().UTC())
	if err != nil {
		m.logger.WarnContext(ctx, "apply durable segment in postgres failed", "conversation_id", sess.ID, "error", err)
		return currentAcked, false, false
	}
	if res.Rejected {
		return res.AckedSeq, true, false
	}
	if m.stream != nil && len(res.CompletedItems) > 0 {
		if delErr := m.stream.DeleteItems(ctx, sess.ID, res.CompletedItems); delErr != nil {
			m.logger.WarnContext(ctx, "delete completed redis items failed", "conversation_id", sess.ID, "error", delErr)
		}
	}
	if res.LastSeq > 0 {
		m.publishHint(ctx, res.WorkspaceID, sess.ID, res.LastSeq)
	}
	return res.AckedSeq, false, true
}

func (m *Manager) effectiveAckedSeq(ctx context.Context, sess *contract.Conversation, instanceID string) int64 {
	var pgAcked int64
	if sess.ReportInstanceID == instanceID {
		pgAcked = sess.AckedReportSeq
	}
	if m.stream == nil {
		return pgAcked
	}
	redisAcked, err := m.stream.GetAckedSeq(ctx, sess.ID, instanceID)
	if err != nil {
		return pgAcked
	}
	return max(pgAcked, redisAcked)
}

func (m *Manager) readInProgressTurnItems(ctx context.Context, conversationID string) map[string]InProgressItem {
	if m.stream == nil {
		return nil
	}
	items, err := m.store.ListItems(ctx, conversationID, "")
	if err != nil || len(items) == 0 {
		return nil
	}
	var ids []string
	for i := range items {
		if items[i].Status == contract.ItemStatusInProgress {
			ids = append(ids, items[i].ItemID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	live, err := m.stream.ReadItems(ctx, conversationID, ids)
	if err != nil {
		return nil
	}
	return live
}

func splitEventSegments(firstSeq int64, events []contract.ExecutionEvent) []eventSegment {
	var out []eventSegment
	for i, ev := range events {
		prog := isProgressEventType(ev.Type)
		seq := firstSeq + int64(i)
		if len(out) == 0 || out[len(out)-1].progress != prog {
			out = append(out, eventSegment{progress: prog, firstSeq: seq, events: []contract.ExecutionEvent{ev}})
			continue
		}
		out[len(out)-1].events = append(out[len(out)-1].events, ev)
	}
	return out
}

func isProgressEventType(eventType string) bool {
	return eventType == "item.delta" || eventType == "item.updated"
}

func needsItemFlush(events []contract.ExecutionEvent) bool {
	for _, ev := range events {
		if ev.Type == "turn.completed" || ev.Type == "session.failed" {
			return true
		}
	}
	return false
}

func parseProgressInput(seq int64, ev contract.ExecutionEvent) ProgressApplyInput {
	in := ProgressApplyInput{Seq: seq, EventType: ev.Type}
	var payload rawEventPayload
	if err := json.Unmarshal([]byte(ev.PayloadJSON), &payload); err != nil {
		return in
	}
	if ev.Type == "item.delta" && payload.Delta != nil {
		in.ItemID = payload.Delta.itemID()
		in.Field = payload.Delta.Field
		in.Delta = payload.Delta.Text
		in.DeltaUTF16 = utf16Len(payload.Delta.Text)
		return in
	}
	if ev.Type == "item.updated" && len(payload.Item) > 0 {
		var item rawItem
		if err := json.Unmarshal(payload.Item, &item); err != nil {
			return in
		}
		in.ItemID = item.itemID()
		in.ItemJSON = string(payload.Item)
		if item.Text != nil && *item.Text != "" {
			in.HasText = true
			in.Text = *item.Text
			in.TextUTF16 = utf16Len(*item.Text)
		}
		if item.Output != "" {
			in.HasOutput = true
			in.Output = item.Output
			in.OutUTF16 = utf16Len(item.Output)
		}
	}
	return in
}
