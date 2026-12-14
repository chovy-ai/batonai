package persistence

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
)

type ingestPayload struct {
	NativeRef   string          `json:"native_ref,omitempty"`
	Item        *ingestItem     `json:"item,omitempty"`
	Task        *ingestTask     `json:"task,omitempty"`
	Interaction *ingestInteract `json:"interaction,omitempty"`
	TurnStatus  string          `json:"turn_status,omitempty"`
	Usage       *ingestUsage    `json:"usage,omitempty"`
	Failure     *ingestFailure  `json:"failure,omitempty"`
}

type ingestItem struct {
	ID     string `json:"id"`
	Kind   string `json:"kind"`
	Status string `json:"status"`
}

type ingestTask struct {
	NativeID    string `json:"native_id"`
	Description string `json:"description"`
	Summary     string `json:"summary"`
	Status      string `json:"status"`
}

type ingestInteract struct {
	ID     string `json:"interaction_id"`
	Kind   string `json:"kind"`
	ItemID string `json:"item_id"`
}

type ingestUsage struct {
	InputTokens       int64   `json:"input_tokens"`
	CachedInputTokens int64   `json:"cached_input_tokens"`
	OutputTokens      int64   `json:"output_tokens"`
	ReasoningTokens   int64   `json:"reasoning_tokens"`
	CostUSD           float64 `json:"cost_usd"`
}

type ingestFailure struct {
	Code   int64  `json:"code"`
	Reason string `json:"reason"`
	Msg    string `json:"msg"`
}

// AdvanceReportCursor advances the persisted report cursor on Hello floor recovery (§6.2).
func (r *Repository) AdvanceReportCursor(ctx context.Context, sessionID, instanceID string, ackedSeq int64) error {
	_, err := r.store.Pool().Exec(ctx, `
		UPDATE conversation.session
		SET report_instance_id = $2, acked_report_seq = $3
		WHERE id = $1 AND (report_instance_id <> $2 OR acked_report_seq < $3)
	`, sessionID, instanceID, ackedSeq)
	if err != nil {
		return fmt.Errorf("advance report cursor: %w", err)
	}
	return nil
}

// FailTurnAndAdvance marks a turn failed and advances the next queued submission in one transaction.
func (r *Repository) FailTurnAndAdvance(
	ctx context.Context,
	sessionID, turnID string,
	errorCode int64,
	errorMsg, nextTurnID string,
	now time.Time,
) (int64, error) {
	var lastSeq int64
	err := r.inTx(ctx, "fail turn and advance tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		if scanErr := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); scanErr != nil {
			return fmt.Errorf("lock session for fail turn: %w", scanErr)
		}
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.turn
			SET status = $2, error_code = $3, error_msg = $4, ended_at = $5
			WHERE id = $1 AND status = $6
		`, turnID, contract.TurnStatusFailed, errorCode, errorMsg, now, contract.TurnStatusRunning); execErr != nil {
			return fmt.Errorf("mark turn failed: %w", execErr)
		}
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.session_submission
			SET status = $2
			WHERE session_id = $1 AND status = $3
		`, sessionID, contract.SubmissionStatusDone, contract.SubmissionStatusRunning); execErr != nil {
			return fmt.Errorf("complete running submission: %w", execErr)
		}
		curSeq++
		if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, &turnID, "", "turn.completed", map[string]any{
			"turn_id": turnID, "status": contract.TurnStatusFailed, "error_code": errorCode, "error_msg": errorMsg,
		}, now); err != nil {
			return err
		}
		if _, execErr := tx.Exec(ctx, `UPDATE conversation.session SET last_seq = $2, completed_turn_id = $3, completion_seq = $2 WHERE id = $1`, sessionID, curSeq, turnID); execErr != nil {
			return fmt.Errorf("update session seq after failure: %w", execErr)
		}
		if r.outbox != nil {
			if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicTurnEnded, turnID, map[string]string{
				"conversation_id": sessionID, "turn_id": turnID,
			}); err != nil {
				return fmt.Errorf("enqueue turn_ended outbox: %w", err)
			}
		}
		_, seq, advErr := r.advanceQueueLocked(ctx, tx, wsID, sessionID, curSeq, nextTurnID, now)
		if advErr != nil {
			return advErr
		}
		lastSeq = seq
		return nil
	})
	return lastSeq, err
}

// ApplyDurableSegment applies durable execution events atomically under SELECT ... FOR UPDATE (§7.3).
func (r *Repository) ApplyDurableSegment(
	ctx context.Context,
	sessionID, instanceID string,
	firstSeq, expectedFloor int64,
	events []contract.ExecutionEvent,
	flushedItems map[string]biz.InProgressItem,
	nextTurnID string,
	now time.Time,
) (biz.DurableSegmentResult, error) {
	var res biz.DurableSegmentResult
	err := r.inTx(ctx, "apply durable segment tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID, repInst string
		var curSeq, pgAcked int64
		if scanErr := tx.QueryRow(ctx, `
			SELECT workspace_id, last_seq, report_instance_id, acked_report_seq
			FROM conversation.session
			WHERE id = $1
			FOR UPDATE
		`, sessionID).Scan(&wsID, &curSeq, &repInst, &pgAcked); scanErr != nil {
			return fmt.Errorf("lock session for durable ingest: %w", scanErr)
		}
		res.WorkspaceID = wsID

		effectiveAcked := expectedFloor
		if repInst == instanceID && pgAcked > effectiveAcked {
			effectiveAcked = pgAcked
		}
		if firstSeq > effectiveAcked+1 {
			res.AckedSeq = effectiveAcked
			res.Rejected = true
			return nil
		}

		acked, curSeq, completed, loopErr := r.applyDurableLoopTx(ctx, tx, wsID, sessionID, curSeq, firstSeq, effectiveAcked, events, flushedItems, nextTurnID, now)
		if loopErr != nil {
			return loopErr
		}
		res.CompletedItems = completed

		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.session
			SET last_seq = $2, report_instance_id = $3, acked_report_seq = $4
			WHERE id = $1
		`, sessionID, curSeq, instanceID, acked); execErr != nil {
			return fmt.Errorf("update session cursor after durable segment: %w", execErr)
		}
		res.AckedSeq = acked
		res.LastSeq = curSeq
		return nil
	})
	return res, err
}

func (r *Repository) applyDurableLoopTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq, firstSeq, effectiveAcked int64,
	events []contract.ExecutionEvent,
	flushedItems map[string]biz.InProgressItem,
	nextTurnID string,
	now time.Time,
) (acked, nextSeq int64, completed []string, err error) {
	acked = effectiveAcked
	nextSeq = curSeq
	for i, ev := range events {
		seqNum := firstSeq + int64(i)
		if seqNum <= acked {
			continue
		}
		var completedItem string
		var applyErr error
		nextSeq, completedItem, applyErr = r.applyOneDurableTx(ctx, tx, wsID, sessionID, nextSeq, ev, flushedItems, nextTurnID, now)
		if applyErr != nil {
			// Invalid event (§7.3): ack anyway, fail turn, enqueue interrupt outbox.
			nextSeq, err = r.handleInvalidEventTx(ctx, tx, wsID, sessionID, nextSeq, ev, applyErr, now)
			if err != nil {
				return acked, nextSeq, completed, err
			}
		}
		if completedItem != "" {
			completed = append(completed, completedItem)
		}
		acked = seqNum
	}
	return acked, nextSeq, completed, nil
}

func (r *Repository) applyOneDurableTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	ev contract.ExecutionEvent,
	flushedItems map[string]biz.InProgressItem,
	nextTurnID string,
	now time.Time,
) (newSeq int64, completedItemID string, err error) {
	var p ingestPayload
	if ev.PayloadJSON != "" {
		if unmarshalErr := json.Unmarshal([]byte(ev.PayloadJSON), &p); unmarshalErr != nil {
			return curSeq, "", fmt.Errorf("decode event payload: %w", unmarshalErr)
		}
	}
	var turnPtr *string
	if ev.TurnID != "" {
		t := ev.TurnID
		turnPtr = &t
	}

	switch ev.Type {
	case "turn.started":
		curSeq++
		return curSeq, "", insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", ev.Type, ev.PayloadJSON, now)
	case "item.started", "item.completed":
		return applyItemEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, ev, &p, now)
	case "interaction.requested":
		return applyInteractionRequestedTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, ev, &p, now)
	case "interaction.resolved":
		return applyInteractionResolvedTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, ev, &p, now)
	case "background_task.changed":
		return applyBackgroundTaskTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, ev, &p, now)
	case "session.updated":
		return applySessionUpdatedTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, ev, &p, now)
	case "turn.completed":
		return r.applyTurnCompletedTx(ctx, tx, wsID, sessionID, curSeq, ev, &p, flushedItems, nextTurnID, now)
	case "session.failed":
		return r.applySessionFailedTx(ctx, tx, wsID, sessionID, curSeq, ev, &p, flushedItems, nextTurnID, now)
	default:
		return curSeq, "", fmt.Errorf("unknown execution event type %q", ev.Type)
	}
}

func applyItemEventTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnPtr *string,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	now time.Time,
) (int64, string, error) {
	if p.Item == nil || p.Item.ID == "" {
		return curSeq, "", errors.New("missing item payload")
	}
	itemRaw, err := json.Marshal(p.Item)
	if err != nil {
		return curSeq, "", fmt.Errorf("marshal item fallback: %w", err)
	}
	itemJSON := extractSubJSON(ev.PayloadJSON, "item", string(itemRaw))
	status := p.Item.Status
	if status == "" {
		if ev.Type == "item.completed" {
			status = contract.ItemStatusCompleted
		} else {
			status = contract.ItemStatusInProgress
		}
	}
	curSeq++
	if _, execErr := tx.Exec(ctx, `
		INSERT INTO conversation.turn_item (session_id, item_id, workspace_id, turn_id, seq, kind, status, payload, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (session_id, item_id) DO UPDATE
		SET status = EXCLUDED.status, payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at
	`, sessionID, p.Item.ID, wsID, ev.TurnID, curSeq, p.Item.Kind, status, itemJSON, now); execErr != nil {
		return curSeq, "", fmt.Errorf("upsert turn_item: %w", execErr)
	}
	if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, p.Item.ID, ev.Type, ev.PayloadJSON, now); err != nil {
		return curSeq, "", err
	}
	if ev.Type == "item.completed" {
		return curSeq, p.Item.ID, nil
	}
	return curSeq, "", nil
}

func applyInteractionRequestedTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnPtr *string,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	now time.Time,
) (int64, string, error) {
	if p.Interaction == nil || p.Interaction.ID == "" {
		return curSeq, "", errors.New("missing interaction payload")
	}
	curSeq++
	if _, execErr := tx.Exec(ctx, `
		INSERT INTO conversation.interaction (id, workspace_id, session_id, turn_id, item_id, kind, payload, status, detached, answer, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, '', $9)
		ON CONFLICT (id) DO NOTHING
	`, p.Interaction.ID, wsID, sessionID, ev.TurnID, p.Interaction.ItemID, p.Interaction.Kind, ev.PayloadJSON, contract.InteractionStatusPending, now); execErr != nil {
		return curSeq, "", fmt.Errorf("insert interaction: %w", execErr)
	}
	return curSeq, "", insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, p.Interaction.ItemID, ev.Type, ev.PayloadJSON, now)
}

func applyInteractionResolvedTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnPtr *string,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	now time.Time,
) (int64, string, error) {
	if p.Interaction != nil && p.Interaction.ID != "" {
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.interaction SET status = $2, resolved_at = $3 WHERE id = $1 AND status = $4
		`, p.Interaction.ID, contract.InteractionStatusCancelled, now, contract.InteractionStatusPending); execErr != nil {
			return curSeq, "", fmt.Errorf("resolve interaction: %w", execErr)
		}
	}
	curSeq++
	return curSeq, "", insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", ev.Type, ev.PayloadJSON, now)
}

func applyBackgroundTaskTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnPtr *string,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	now time.Time,
) (int64, string, error) {
	if p.Task == nil || p.Task.NativeID == "" {
		return curSeq, "", errors.New("missing background task payload")
	}
	if _, execErr := tx.Exec(ctx, `
		INSERT INTO conversation.session_background_task (session_id, task_ref, workspace_id, turn_id, item_id, description, summary, status)
		VALUES ($1, $2, $3, $4, '', $5, $6, $7)
		ON CONFLICT (session_id, task_ref) DO UPDATE
		SET description = EXCLUDED.description, summary = EXCLUDED.summary, status = EXCLUDED.status
	`, sessionID, p.Task.NativeID, wsID, ev.TurnID, p.Task.Description, p.Task.Summary, p.Task.Status); execErr != nil {
		return curSeq, "", fmt.Errorf("upsert background task: %w", execErr)
	}
	curSeq++
	return curSeq, "", insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", ev.Type, ev.PayloadJSON, now)
}

func applySessionUpdatedTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnPtr *string,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	now time.Time,
) (int64, string, error) {
	if ev.NativeSessionID != "" && p.NativeRef != "" {
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.native_session SET native_ref = $2, status = $3 WHERE id = $1
		`, ev.NativeSessionID, p.NativeRef, contract.NativeStatusActive); execErr != nil {
			return curSeq, "", fmt.Errorf("update native ref: %w", execErr)
		}
	}
	curSeq++
	return curSeq, "", insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", ev.Type, ev.PayloadJSON, now)
}

func (r *Repository) applyTurnCompletedTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	flushedItems map[string]biz.InProgressItem,
	nextTurnID string,
	now time.Time,
) (int64, string, error) {
	if err := flushInProgressItemsTx(ctx, tx, sessionID, ev.TurnID, flushedItems, now); err != nil {
		return curSeq, "", err
	}
	status := p.TurnStatus
	if status == "" {
		status = contract.TurnStatusCompleted
	}
	var errCode int64
	var errMsg string
	if p.Failure != nil {
		errCode = p.Failure.Code
		errMsg = p.Failure.Msg
	}
	var inTok, cachedTok, outTok, reasonTok int64
	var cost float64
	if p.Usage != nil {
		inTok, cachedTok, outTok, reasonTok, cost = p.Usage.InputTokens, p.Usage.CachedInputTokens, p.Usage.OutputTokens, p.Usage.ReasoningTokens, p.Usage.CostUSD
	}
	if ev.TurnID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.turn
			SET status = $2, error_code = $3, error_msg = $4,
			    input_tokens = $5, cached_input_tokens = $6, output_tokens = $7, reasoning_tokens = $8, cost_usd = $9,
			    ended_at = $10
			WHERE id = $1
		`, ev.TurnID, status, errCode, errMsg, inTok, cachedTok, outTok, reasonTok, cost, now); err != nil {
			return curSeq, "", fmt.Errorf("complete turn: %w", err)
		}
	}
	if _, err := tx.Exec(ctx, `UPDATE conversation.session_submission SET status = $2 WHERE session_id = $1 AND status = $3`,
		sessionID, contract.SubmissionStatusDone, contract.SubmissionStatusRunning); err != nil {
		return curSeq, "", fmt.Errorf("finish running submission: %w", err)
	}
	curSeq++
	var turnPtr *string
	if ev.TurnID != "" {
		t := ev.TurnID
		turnPtr = &t
	}
	if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", ev.Type, ev.PayloadJSON, now); err != nil {
		return curSeq, "", err
	}
	if _, err := tx.Exec(ctx, `UPDATE conversation.session SET completed_turn_id = $2, completion_seq = $3 WHERE id = $1`, sessionID, ev.TurnID, curSeq); err != nil {
		return curSeq, "", fmt.Errorf("update completion seq: %w", err)
	}
	if r.outbox != nil && ev.TurnID != "" {
		if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicTurnEnded, ev.TurnID, map[string]string{
			"conversation_id": sessionID, "turn_id": ev.TurnID,
		}); err != nil {
			return curSeq, "", fmt.Errorf("enqueue turn_ended: %w", err)
		}
	}
	_, seq, advErr := r.advanceQueueLocked(ctx, tx, wsID, sessionID, curSeq, nextTurnID, now)
	return seq, "", advErr
}

func (r *Repository) applySessionFailedTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	ev contract.ExecutionEvent,
	p *ingestPayload,
	flushedItems map[string]biz.InProgressItem,
	nextTurnID string,
	now time.Time,
) (int64, string, error) {
	if err := flushInProgressItemsTx(ctx, tx, sessionID, ev.TurnID, flushedItems, now); err != nil {
		return curSeq, "", err
	}
	var errCode int64
	var errMsg string
	if p.Failure != nil {
		errCode, errMsg = p.Failure.Code, p.Failure.Msg
	}
	if biz.LostOn(errCode) && ev.NativeSessionID != "" {
		if _, err := tx.Exec(ctx, `UPDATE conversation.native_session SET status = $2 WHERE id = $1`, ev.NativeSessionID, contract.NativeStatusRetired); err != nil {
			return curSeq, "", fmt.Errorf("retire lost native session: %w", err)
		}
	}
	if ev.TurnID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.turn SET status = $2, error_code = $3, error_msg = $4, ended_at = $5
			WHERE id = $1 AND status = $6
		`, ev.TurnID, contract.TurnStatusFailed, errCode, errMsg, now, contract.TurnStatusRunning); err != nil {
			return curSeq, "", fmt.Errorf("fail turn on session.failed: %w", err)
		}
	}
	curSeq++
	var turnPtr *string
	if ev.TurnID != "" {
		t := ev.TurnID
		turnPtr = &t
	}
	if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", ev.Type, ev.PayloadJSON, now); err != nil {
		return curSeq, "", err
	}
	_, seq, advErr := r.advanceQueueLocked(ctx, tx, wsID, sessionID, curSeq, nextTurnID, now)
	return seq, "", advErr
}

func (r *Repository) handleInvalidEventTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	ev contract.ExecutionEvent,
	cause error,
	now time.Time,
) (int64, error) {
	if ev.TurnID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.turn SET status = $2, error_msg = $3, ended_at = $4
			WHERE id = $1 AND status = $5
		`, ev.TurnID, contract.TurnStatusFailed, cause.Error(), now, contract.TurnStatusRunning); err != nil {
			return curSeq, fmt.Errorf("fail turn on invalid event: %w", err)
		}
		if r.outbox != nil {
			if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicInterruptTurn, "invalid-"+ev.TurnID, map[string]string{
				"conversation_id": sessionID, "turn_id": ev.TurnID, "native_session_id": ev.NativeSessionID,
			}); err != nil {
				return curSeq, fmt.Errorf("enqueue interrupt on invalid event: %w", err)
			}
		}
	}
	curSeq++
	var turnPtr *string
	if ev.TurnID != "" {
		t := ev.TurnID
		turnPtr = &t
	}
	if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, turnPtr, "", "turn.completed", map[string]any{
		"status": contract.TurnStatusFailed, "error_msg": cause.Error(),
	}, now); err != nil {
		return curSeq, err
	}
	return curSeq, nil
}

// RecoverSessionAfterRestart settles a session when the sandbox's executor instance advanced (§7.6).
func (r *Repository) RecoverSessionAfterRestart(
	ctx context.Context,
	sessionID, newInstanceID string,
	flushedItems map[string]biz.InProgressItem,
	now time.Time,
) (lastSeq int64, recovered bool, itemIDs []string, err error) {
	err = r.inTx(ctx, "recover session after restart tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID, activeNativeID string
		var curSeq int64
		if scanErr := tx.QueryRow(ctx, `
			SELECT workspace_id, active_native_session_id, last_seq
			FROM conversation.session WHERE id = $1 FOR UPDATE
		`, sessionID).Scan(&wsID, &activeNativeID, &curSeq); scanErr != nil {
			return fmt.Errorf("lock session for restart recovery: %w", scanErr)
		}

		turnID, turnInst, findErr := loadRunningTurnTx(ctx, tx, sessionID)
		if findErr != nil || turnID == "" || turnInst == newInstanceID {
			return findErr
		}
		if flushErr := flushInProgressItemsTx(ctx, tx, sessionID, turnID, flushedItems, now); flushErr != nil {
			return flushErr
		}
		for id := range flushedItems {
			itemIDs = append(itemIDs, id)
		}
		if resetErr := interruptSessionStateOnRestartTx(ctx, tx, sessionID, turnID, activeNativeID, now); resetErr != nil {
			return resetErr
		}

		curSeq++
		if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, &turnID, "", "turn.completed", map[string]any{
			"turn_id": turnID, "status": contract.TurnStatusInterrupted, "error_code": contract.CodeDaemonRestarted,
		}, now); err != nil {
			return err
		}
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.session
			SET last_seq = $2, completed_turn_id = $3, completion_seq = $2
			WHERE id = $1
		`, sessionID, curSeq, turnID); execErr != nil {
			return fmt.Errorf("update session after recovery: %w", execErr)
		}
		lastSeq = curSeq
		recovered = true
		return nil
	})
	return lastSeq, recovered, itemIDs, err
}

func loadRunningTurnTx(ctx context.Context, tx pgx.Tx, sessionID string) (turnID, instanceID string, err error) {
	scanErr := tx.QueryRow(ctx, `
		SELECT id, instance_id FROM conversation.turn
		WHERE session_id = $1 AND status = $2
		ORDER BY seq DESC LIMIT 1
	`, sessionID, contract.TurnStatusRunning).Scan(&turnID, &instanceID)
	if scanErr != nil {
		if errors.Is(scanErr, pgx.ErrNoRows) {
			return "", "", nil
		}
		return "", "", fmt.Errorf("load running turn for recovery: %w", scanErr)
	}
	return turnID, instanceID, nil
}

func interruptSessionStateOnRestartTx(ctx context.Context, tx pgx.Tx, sessionID, turnID, activeNativeID string, now time.Time) error {
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.turn
		SET status = $2, error_code = $3, error_msg = 'agent_daemon_restarted', ended_at = $4
		WHERE id = $1
	`, turnID, contract.TurnStatusInterrupted, contract.CodeDaemonRestarted, now); err != nil {
		return fmt.Errorf("interrupt turn on restart: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.session_background_task
		SET status = $2 WHERE session_id = $1 AND status = $3
	`, sessionID, contract.ItemStatusCancelled, contract.ItemStatusInProgress); err != nil {
		return fmt.Errorf("cancel background tasks on restart: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.interaction
		SET detached = true WHERE session_id = $1 AND status = $2
	`, sessionID, contract.InteractionStatusPending); err != nil {
		return fmt.Errorf("detach pending interactions on restart: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.session_queue
		SET paused = true, error_code = $2, error_msg = 'agent_daemon_restarted', revision = revision + 1
		WHERE session_id = $1
	`, sessionID, contract.CodeDaemonRestarted); err != nil {
		return fmt.Errorf("pause queue on restart: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.session_submission
		SET status = $2 WHERE session_id = $1 AND status = $3
	`, sessionID, contract.SubmissionStatusDone, contract.SubmissionStatusRunning); err != nil {
		return fmt.Errorf("close running submission on restart: %w", err)
	}
	if activeNativeID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.native_session
			SET status = $2
			WHERE id = $1 AND status = $3 AND native_ref = ''
		`, activeNativeID, contract.NativeStatusRetired, contract.NativeStatusPending); err != nil {
			return fmt.Errorf("retire stale pending native session: %w", err)
		}
	}
	return nil
}

func flushInProgressItemsTx(ctx context.Context, tx pgx.Tx, sessionID, turnID string, flushed map[string]biz.InProgressItem, now time.Time) error {
	if len(flushed) == 0 {
		return nil
	}
	for itemID, acc := range flushed {
		var existing string
		err := tx.QueryRow(ctx, `SELECT payload FROM conversation.turn_item WHERE session_id = $1 AND item_id = $2`, sessionID, itemID).Scan(&existing)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				continue
			}
			return fmt.Errorf("read item %s for flush: %w", itemID, err)
		}
		merged := biz.MergeStreamedPayload(existing, acc)
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.turn_item SET payload = $3, updated_at = $4
			WHERE session_id = $1 AND item_id = $2 AND ($5 = '' OR turn_id = $5)
		`, sessionID, itemID, merged, now, turnID); err != nil {
			return fmt.Errorf("flush item %s snapshot: %w", itemID, err)
		}
	}
	return nil
}

func extractSubJSON(parentJSON, key, fallback string) string {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal([]byte(parentJSON), &raw); err != nil {
		return fallback
	}
	if sub, ok := raw[key]; ok && len(sub) > 0 {
		return string(sub)
	}
	return fallback
}
