package persistence

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
)

// CreateTurnCommand writes the turn command under the session lock unless the turn already has one
// or is no longer running (docs/domains/cloud-agent-design.md 7.1).
func (r *Repository) CreateTurnCommand(ctx context.Context, sessionID string, cmd *biz.CommandRecord, now time.Time) (bool, error) {
	created := false
	err := r.inTx(ctx, "create turn command tx", func(ctx context.Context, tx pgx.Tx) error {
		if err := lockSessionTx(ctx, tx, sessionID); err != nil {
			return err
		}
		var status string
		if err := tx.QueryRow(ctx, `SELECT status FROM conversation.turn WHERE id = $1`, cmd.TurnID).Scan(&status); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return fmt.Errorf("load turn for command: %w", err)
		}
		if status != contract.TurnStatusRunning {
			return nil
		}
		var exists bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM conversation.command WHERE turn_id = $1 AND kind = $2)
		`, cmd.TurnID, contract.CommandKindTurn).Scan(&exists); err != nil {
			return fmt.Errorf("check existing turn command: %w", err)
		}
		if exists {
			return nil
		}
		if err := r.insertCommandLocked(ctx, tx, sessionID, cmd, now); err != nil {
			return err
		}
		created = true
		return nil
	})
	return created, err
}

// InsertCommand writes a control command under the session lock.
func (r *Repository) InsertCommand(ctx context.Context, sessionID string, cmd *biz.CommandRecord, now time.Time) error {
	return r.inTx(ctx, "insert command tx", func(ctx context.Context, tx pgx.Tx) error {
		if err := lockSessionTx(ctx, tx, sessionID); err != nil {
			return err
		}
		return r.insertCommandLocked(ctx, tx, sessionID, cmd, now)
	})
}

// ListPendingCommands returns the sandbox's pending commands, oldest first.
func (r *Repository) ListPendingCommands(ctx context.Context, sandboxID string, limit int) ([]contract.Command, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT id, workspace_id, session_id, sandbox_id, seq, kind, turn_id, native_session_id, payload, status, created_at
		FROM conversation.command
		WHERE sandbox_id = $1 AND status = $2
		ORDER BY created_at ASC, seq ASC
		LIMIT $3
	`, sandboxID, contract.CommandStatusPending, limit)
	if err != nil {
		return nil, fmt.Errorf("query pending commands: %w", err)
	}
	defer rows.Close()
	var out []contract.Command
	for rows.Next() {
		var c contract.Command
		if err := rows.Scan(&c.ID, &c.WorkspaceID, &c.ConversationID, &c.SandboxID, &c.Seq, &c.Kind, &c.TurnID,
			&c.NativeSessionID, &c.Payload, &c.Status, &c.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan pending command: %w", err)
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate pending commands: %w", err)
	}
	return out, nil
}

// MarkCommandsDelivered moves the sandbox's pending commands with these ids to delivered.
func (r *Repository) MarkCommandsDelivered(ctx context.Context, sandboxID string, ids []string, now time.Time) error {
	if _, err := r.store.Pool().Exec(ctx, `
		UPDATE conversation.command
		SET status = $3, delivered_at = $4
		WHERE sandbox_id = $1 AND id = ANY($2) AND status = $5
	`, sandboxID, ids, contract.CommandStatusDelivered, now, contract.CommandStatusPending); err != nil {
		return fmt.Errorf("mark commands delivered: %w", err)
	}
	return nil
}

// ClaimCommand claims a turn command under the session lock (C23). A command whose turn already
// ended is cancelled here.
func (r *Repository) ClaimCommand(ctx context.Context, sandboxID, commandID, instanceID string, now time.Time) (string, error) {
	var sessionID string
	if err := r.store.Pool().QueryRow(ctx, `
		SELECT session_id FROM conversation.command WHERE id = $1 AND sandbox_id = $2 AND kind = $3
	`, commandID, sandboxID, contract.CommandKindTurn).Scan(&sessionID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", biz.ErrRecordNotFound
		}
		return "", fmt.Errorf("load command for claim: %w", err)
	}
	var result string
	err := r.inTx(ctx, "claim command tx", func(ctx context.Context, tx pgx.Tx) error {
		if err := lockSessionTx(ctx, tx, sessionID); err != nil {
			if errors.Is(err, biz.ErrRecordNotFound) {
				result = contract.ClaimResultCancelled // the conversation was deleted
				return nil
			}
			return err
		}
		var err error
		result, err = claimLockedTx(ctx, tx, commandID, instanceID, now)
		return err
	})
	if err != nil {
		return "", err
	}
	return result, nil
}

// claimLockedTx decides a claim with the session row locked.
func claimLockedTx(ctx context.Context, tx pgx.Tx, commandID, instanceID string, now time.Time) (string, error) {
	var status, turnID string
	if err := tx.QueryRow(ctx, `SELECT status, turn_id FROM conversation.command WHERE id = $1 FOR UPDATE`, commandID).Scan(&status, &turnID); err != nil {
		return "", fmt.Errorf("lock command for claim: %w", err)
	}
	switch status {
	case contract.CommandStatusClaimed:
		return reclaimResultTx(ctx, tx, turnID, instanceID)
	case contract.CommandStatusCancelled:
		return contract.ClaimResultCancelled, nil
	}
	tag, err := tx.Exec(ctx, `
		UPDATE conversation.turn SET instance_id = $2 WHERE id = $1 AND status = $3
	`, turnID, instanceID, contract.TurnStatusRunning)
	if err != nil {
		return "", fmt.Errorf("record turn instance on claim: %w", err)
	}
	next, result := contract.CommandStatusClaimed, contract.ClaimResultExecute
	if tag.RowsAffected() == 0 {
		next, result = contract.CommandStatusCancelled, contract.ClaimResultCancelled
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.command SET status = $2, claimed_at = $3 WHERE id = $1
	`, commandID, next, now); err != nil {
		return "", fmt.Errorf("update command on claim: %w", err)
	}
	return result, nil
}

// reclaimResultTx answers a repeated claim: run again only on the instance that claimed it while
// the turn still runs (the executor deduplicates Send); a restarted executor must not run a claimed
// turn a second time (C24).
func reclaimResultTx(ctx context.Context, tx pgx.Tx, turnID, instanceID string) (string, error) {
	var turnStatus, turnInst string
	err := tx.QueryRow(ctx, `SELECT status, instance_id FROM conversation.turn WHERE id = $1`, turnID).Scan(&turnStatus, &turnInst)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return "", fmt.Errorf("load claimed turn: %w", err)
	}
	if turnStatus == contract.TurnStatusRunning && turnInst == instanceID {
		return contract.ClaimResultExecute, nil
	}
	return contract.ClaimResultCancelled, nil
}

// PurgeCommandsBefore deletes finished commands created before cutoff: claimed or cancelled turn
// commands and delivered control commands.
func (r *Repository) PurgeCommandsBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	tag, err := r.store.Pool().Exec(ctx, `
		DELETE FROM conversation.command
		WHERE created_at < $1
		  AND (status IN ($2, $3) OR (kind <> $4 AND status = $5))
	`, cutoff, contract.CommandStatusClaimed, contract.CommandStatusCancelled, contract.CommandKindTurn, contract.CommandStatusDelivered)
	if err != nil {
		return 0, fmt.Errorf("purge finished commands: %w", err)
	}
	return tag.RowsAffected(), nil
}

// FailClaimedTurnCommand ends the running turn of a claimed turn command that belongs to sandboxID.
func (r *Repository) FailClaimedTurnCommand(
	ctx context.Context,
	sandboxID, commandID string,
	code int64,
	msg, nextTurnID string,
	now time.Time,
) (sessionID string, lastSeq int64, err error) {
	var turnID, status string
	if err := r.store.Pool().QueryRow(ctx, `
		SELECT session_id, turn_id, status FROM conversation.command WHERE id = $1 AND sandbox_id = $2 AND kind = $3
	`, commandID, sandboxID, contract.CommandKindTurn).Scan(&sessionID, &turnID, &status); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", 0, biz.ErrRecordNotFound
		}
		return "", 0, fmt.Errorf("load command for failure: %w", err)
	}
	if status != contract.CommandStatusClaimed {
		return sessionID, 0, nil
	}
	err = r.inTx(ctx, "fail claimed turn tx", func(ctx context.Context, tx pgx.Tx) error {
		wsID, curSeq, running, lockErr := lockSessionWithTurnTx(ctx, tx, sessionID, turnID)
		if lockErr != nil || !running {
			return lockErr
		}
		lastSeq, err = r.endTurnLocked(ctx, tx, wsID, sessionID, curSeq, turnID, contract.TurnStatusFailed, code, msg, nextTurnID, now)
		return err
	})
	if errors.Is(err, biz.ErrRecordNotFound) {
		return sessionID, 0, nil
	}
	return sessionID, lastSeq, err
}

// ListUndispatchedTurns lists running turns started before startedBefore that have no turn command.
func (r *Repository) ListUndispatchedTurns(ctx context.Context, startedBefore time.Time, limit int) ([]biz.TurnRef, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT t.session_id, t.id FROM conversation.turn t
		WHERE t.status = $1 AND t.started_at < $2
		  AND NOT EXISTS (SELECT 1 FROM conversation.command c WHERE c.turn_id = t.id AND c.kind = $3)
		ORDER BY t.started_at ASC
		LIMIT $4
	`, contract.TurnStatusRunning, startedBefore, contract.CommandKindTurn, limit)
	if err != nil {
		return nil, fmt.Errorf("query undispatched turns: %w", err)
	}
	defer rows.Close()
	var out []biz.TurnRef
	for rows.Next() {
		var ref biz.TurnRef
		if err := rows.Scan(&ref.SessionID, &ref.TurnID); err != nil {
			return nil, fmt.Errorf("scan undispatched turn: %w", err)
		}
		out = append(out, ref)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate undispatched turns: %w", err)
	}
	return out, nil
}

// FailUndispatchedTurn fails turnID if it still runs without a turn command (checked under the
// session lock, so a late CreateTurnCommand either wins or sees the turn ended).
func (r *Repository) FailUndispatchedTurn(ctx context.Context, sessionID, turnID string, code int64, msg, nextTurnID string, now time.Time) (int64, error) {
	var lastSeq int64
	err := r.inTx(ctx, "fail undispatched turn tx", func(ctx context.Context, tx pgx.Tx) error {
		wsID, curSeq, running, err := lockSessionWithTurnTx(ctx, tx, sessionID, turnID)
		if err != nil || !running {
			return err
		}
		var exists bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM conversation.command WHERE turn_id = $1 AND kind = $2)
		`, turnID, contract.CommandKindTurn).Scan(&exists); err != nil {
			return fmt.Errorf("check turn command: %w", err)
		}
		if exists {
			return nil
		}
		lastSeq, err = r.endTurnLocked(ctx, tx, wsID, sessionID, curSeq, turnID, contract.TurnStatusFailed, code, msg, nextTurnID, now)
		return err
	})
	if errors.Is(err, biz.ErrRecordNotFound) {
		return 0, nil
	}
	return lastSeq, err
}

// CloseSession closes a conversation whose sandbox disk is gone (C27): unclaimed commands are
// cancelled, the running turn is interrupted, queued input, background tasks and pending
// interactions are ended. Returns lastSeq 0 when it was already closed.
func (r *Repository) CloseSession(ctx context.Context, sessionID, reason string, now time.Time) (int64, error) {
	var lastSeq int64
	err := r.inTx(ctx, "close session tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		var closedAt *time.Time
		if err := tx.QueryRow(ctx, `
			SELECT workspace_id, last_seq, closed_at FROM conversation.session WHERE id = $1 FOR UPDATE
		`, sessionID).Scan(&wsID, &curSeq, &closedAt); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return nil
			}
			return fmt.Errorf("lock session for close: %w", err)
		}
		if closedAt != nil {
			return nil
		}
		if err := endSessionWorkTx(ctx, tx, sessionID, now); err != nil {
			return err
		}
		var turnID string
		err := tx.QueryRow(ctx, `
			UPDATE conversation.turn SET status = $2, error_code = $3, error_msg = $4, ended_at = $5
			WHERE session_id = $1 AND status = $6
			RETURNING id
		`, sessionID, contract.TurnStatusInterrupted, int64(contract.ErrClosed.Code()), reason, now, contract.TurnStatusRunning).Scan(&turnID)
		switch {
		case errors.Is(err, pgx.ErrNoRows):
		case err != nil:
			return fmt.Errorf("interrupt turn on close: %w", err)
		default:
			curSeq++
			if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, &turnID, "", "turn.completed", map[string]any{
				"turn_id": turnID, "status": contract.TurnStatusInterrupted, "error_code": contract.ErrClosed.Code(), "error_msg": reason,
			}, now); err != nil {
				return err
			}
		}
		curSeq++
		if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, nil, "", "conversation.updated", map[string]any{
			"closed_at": now, "close_reason": reason,
		}, now); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.session SET closed_at = $2, close_reason = $3, last_seq = $4 WHERE id = $1
		`, sessionID, now, reason, curSeq); err != nil {
			return fmt.Errorf("mark session closed: %w", err)
		}
		lastSeq = curSeq
		return nil
	})
	return lastSeq, err
}

// endSessionWorkTx cancels a closing session's unclaimed commands and ends its queued input,
// background tasks and pending interactions.
func endSessionWorkTx(ctx context.Context, tx pgx.Tx, sessionID string, now time.Time) error {
	steps := []struct {
		what string
		sql  string
		args []any
	}{
		{
			"cancel commands", `UPDATE conversation.command SET status = $2 WHERE session_id = $1 AND status IN ($3, $4)`,
			[]any{sessionID, contract.CommandStatusCancelled, contract.CommandStatusPending, contract.CommandStatusDelivered},
		},
		{
			"end submissions", `UPDATE conversation.session_submission SET status = $2 WHERE session_id = $1 AND status IN ($3, $4)`,
			[]any{sessionID, contract.SubmissionStatusDone, contract.SubmissionStatusQueued, contract.SubmissionStatusRunning},
		},
		{
			"cancel background tasks", `UPDATE conversation.session_background_task SET status = $2 WHERE session_id = $1 AND status = $3`,
			[]any{sessionID, contract.ItemStatusCancelled, contract.ItemStatusInProgress},
		},
		{
			"cancel interactions", `UPDATE conversation.interaction SET status = $2, resolved_at = $3 WHERE session_id = $1 AND status = $4`,
			[]any{sessionID, contract.InteractionStatusCancelled, now, contract.InteractionStatusPending},
		},
	}
	for _, st := range steps {
		if _, err := tx.Exec(ctx, st.sql, st.args...); err != nil {
			return fmt.Errorf("%s on close: %w", st.what, err)
		}
	}
	return nil
}

// lockSessionWithTurnTx locks the session row and reports whether turnID is still running.
func lockSessionWithTurnTx(ctx context.Context, tx pgx.Tx, sessionID, turnID string) (wsID string, curSeq int64, running bool, err error) {
	if err := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", 0, false, biz.ErrRecordNotFound
		}
		return "", 0, false, fmt.Errorf("lock session: %w", err)
	}
	var status string
	if err := tx.QueryRow(ctx, `SELECT status FROM conversation.turn WHERE id = $1`, turnID).Scan(&status); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return wsID, curSeq, false, nil
		}
		return "", 0, false, fmt.Errorf("load turn: %w", err)
	}
	return wsID, curSeq, status == contract.TurnStatusRunning, nil
}

// RequestInterrupt interrupts the running turn under the session lock (C23). Before the turn's
// command is claimed the turn ends here, the command is cancelled and the queue advances; after the
// claim an interrupt command is written and the turn ends when the sandbox reports.
func (r *Repository) RequestInterrupt(ctx context.Context, sessionID, cmdID, nextTurnID string, now time.Time) (biz.InterruptResult, error) {
	var out biz.InterruptResult
	err := r.inTx(ctx, "request interrupt tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		if err := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return biz.ErrRecordNotFound
			}
			return fmt.Errorf("lock session for interrupt: %w", err)
		}
		turn, err := markRunningTurnInterruptTx(ctx, tx, sessionID, now)
		if err != nil {
			return err
		}
		out.Turn = turn
		claimed, err := turnCommandClaimedTx(ctx, tx, turn.ID)
		if err != nil {
			return err
		}
		if claimed {
			return r.insertInterruptCommandLocked(ctx, tx, sessionID, cmdID, &turn, now)
		}
		// Not claimed (or the command is not written yet): the sandbox never ran it.
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.command SET status = $3 WHERE turn_id = $1 AND kind = $2 AND status <> $4
		`, turn.ID, contract.CommandKindTurn, contract.CommandStatusCancelled, contract.CommandStatusClaimed); err != nil {
			return fmt.Errorf("cancel unclaimed turn command: %w", err)
		}
		seq, err := r.endTurnLocked(ctx, tx, wsID, sessionID, curSeq, turn.ID, contract.TurnStatusInterrupted, 0, "", nextTurnID, now)
		if err != nil {
			return err
		}
		out.Settled = true
		out.LastSeq = seq
		return nil
	})
	return out, err
}

func markRunningTurnInterruptTx(ctx context.Context, tx pgx.Tx, sessionID string, now time.Time) (contract.Turn, error) {
	turn, err := scanTurn(tx.QueryRow(ctx, `
		UPDATE conversation.turn
		SET interrupt_requested_at = COALESCE(interrupt_requested_at, $3)
		WHERE id = (
			SELECT id FROM conversation.turn
			WHERE session_id = $1 AND status = $2
			ORDER BY seq DESC LIMIT 1
		)
		RETURNING id, workspace_id, session_id, seq, native_session_id, instance_id, status,
		          error_code, error_msg, input_tokens, cached_input_tokens, output_tokens,
		          reasoning_tokens, cost_usd, started_at, ended_at
	`, sessionID, contract.TurnStatusRunning, now))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.Turn{}, biz.ErrRecordNotFound
		}
		return contract.Turn{}, fmt.Errorf("mark turn interrupt: %w", err)
	}
	return turn, nil
}

func turnCommandClaimedTx(ctx context.Context, tx pgx.Tx, turnID string) (bool, error) {
	var status string
	err := tx.QueryRow(ctx, `
		SELECT status FROM conversation.command WHERE turn_id = $1 AND kind = $2
	`, turnID, contract.CommandKindTurn).Scan(&status)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return false, nil
		}
		return false, fmt.Errorf("load turn command for interrupt: %w", err)
	}
	return status == contract.CommandStatusClaimed, nil
}

func (r *Repository) insertInterruptCommandLocked(ctx context.Context, tx pgx.Tx, sessionID, cmdID string, turn *contract.Turn, now time.Time) error {
	payload, err := biz.EncodePayload(biz.InterruptPayload{TurnID: turn.ID})
	if err != nil {
		return fmt.Errorf("encode interrupt payload: %w", err)
	}
	return r.insertCommandLocked(ctx, tx, sessionID, &biz.CommandRecord{
		ID:              cmdID,
		Kind:            contract.CommandKindInterrupt,
		TurnID:          turn.ID,
		NativeSessionID: turn.NativeSessionID,
		Payload:         payload,
	}, now)
}

// endTurnLocked ends a running turn that the sandbox never ran, then advances the queue.
func (r *Repository) endTurnLocked(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnID, status string,
	errorCode int64,
	errorMsg, nextTurnID string,
	now time.Time,
) (int64, error) {
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.turn
		SET status = $2, error_code = $3, error_msg = $4, ended_at = $5
		WHERE id = $1 AND status = $6
	`, turnID, status, errorCode, errorMsg, now, contract.TurnStatusRunning); err != nil {
		return curSeq, fmt.Errorf("end turn: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.session_submission
		SET status = $2
		WHERE session_id = $1 AND status = $3
	`, sessionID, contract.SubmissionStatusDone, contract.SubmissionStatusRunning); err != nil {
		return curSeq, fmt.Errorf("complete running submission: %w", err)
	}
	curSeq++
	if err := insertEventTx(ctx, tx, wsID, sessionID, curSeq, &turnID, "", "turn.completed", map[string]any{
		"turn_id": turnID, "status": status, "error_code": errorCode, "error_msg": errorMsg,
	}, now); err != nil {
		return curSeq, err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE conversation.session SET last_seq = $2, completed_turn_id = $3, completion_seq = $2 WHERE id = $1
	`, sessionID, curSeq, turnID); err != nil {
		return curSeq, fmt.Errorf("update session seq after turn end: %w", err)
	}
	if r.outbox != nil {
		if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicTurnEnded, turnID, map[string]string{
			"conversation_id": sessionID, "turn_id": turnID,
		}); err != nil {
			return curSeq, fmt.Errorf("enqueue turn_ended outbox: %w", err)
		}
	}
	_, seq, err := r.advanceQueueLocked(ctx, tx, wsID, sessionID, curSeq, nextTurnID, now)
	return seq, err
}

// insertCommandLocked assigns the next command seq of a locked session, inserts the command and
// rings the doorbell outbox (C22).
func (r *Repository) insertCommandLocked(ctx context.Context, tx pgx.Tx, sessionID string, cmd *biz.CommandRecord, now time.Time) error {
	var wsID, sandboxID string
	var seq int64
	if err := tx.QueryRow(ctx, `
		UPDATE conversation.session SET last_command_seq = last_command_seq + 1
		WHERE id = $1
		RETURNING workspace_id, sandbox_id, last_command_seq
	`, sessionID).Scan(&wsID, &sandboxID, &seq); err != nil {
		return fmt.Errorf("assign command seq: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO conversation.command (
			id, workspace_id, session_id, sandbox_id, seq, kind, turn_id, native_session_id, payload, status, created_at
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`, cmd.ID, wsID, sessionID, sandboxID, seq, cmd.Kind, cmd.TurnID, cmd.NativeSessionID, cmd.Payload,
		contract.CommandStatusPending, now); err != nil {
		return fmt.Errorf("insert command: %w", err)
	}
	if r.outbox != nil {
		if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicCommandCreated, cmd.ID, map[string]string{
			"sandbox_id": sandboxID,
		}); err != nil {
			return fmt.Errorf("enqueue command_created outbox: %w", err)
		}
	}
	return nil
}

func lockSessionTx(ctx context.Context, tx pgx.Tx, sessionID string) error {
	var id string
	if err := tx.QueryRow(ctx, `SELECT id FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&id); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return biz.ErrRecordNotFound
		}
		return fmt.Errorf("lock session: %w", err)
	}
	return nil
}
