// Package persistence implements single-module PostgreSQL storage and transactional outbox writes for conversation.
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
	"github.com/chovy-ai/batonai/server/internal/infra/outbox"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Repository implements biz.Store over PostgreSQL with single-module transactions (S16, C18).
type Repository struct {
	store  store.Service
	outbox outbox.Writer
}

var _ biz.Store = (*Repository)(nil)

// NewRepository constructs a PostgreSQL conversation repository.
func NewRepository(st store.Service, ob outbox.Writer) *Repository {
	return &Repository{store: st, outbox: ob}
}

// CreateSession inserts a new conversation session and its queue row atomically.
func (r *Repository) CreateSession(ctx context.Context, sess *contract.Conversation) error {
	return r.inTx(ctx, "create session tx", func(ctx context.Context, tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `
			INSERT INTO conversation.session (
				id, workspace_id, sandbox_id, provider, cwd, model, reasoning_effort, speed,
				permission_mode, active_native_session_id, last_seq, report_instance_id, acked_report_seq,
				title, title_state, pinned, archived, last_turn_sent_at,
				completed_turn_id, completion_seq, read_completion_seq, created_at,
				last_command_seq, closed_at, close_reason
			) VALUES (
				$1, $2, $3, $4, $5, $6, $7, $8,
				$9, '', 0, '', 0,
				$10, $11, false, false, NULL,
				'', 0, 0, $12,
				0, NULL, ''
			)
		`, sess.ID, sess.WorkspaceID, sess.SandboxID, sess.Provider, sess.Cwd, sess.Model,
			sess.ReasoningEffort, sess.Speed, sess.PermissionMode, sess.Title, sess.TitleState, sess.CreatedAt)
		if err != nil {
			return fmt.Errorf("insert session: %w", err)
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO conversation.session_queue (session_id, workspace_id, revision, paused, error_code, error_msg)
			VALUES ($1, $2, 0, false, 0, '')
		`, sess.ID, sess.WorkspaceID)
		if err != nil {
			return fmt.Errorf("insert session queue: %w", err)
		}
		return nil
	})
}

// GetSession loads a conversation along with queue summary and any running turn ID.
func (r *Repository) GetSession(ctx context.Context, id string) (contract.Conversation, error) {
	row := r.store.Pool().QueryRow(ctx, `
		SELECT s.id, s.workspace_id, s.sandbox_id, s.provider, s.cwd, s.model, s.reasoning_effort, s.speed,
		       s.permission_mode, s.active_native_session_id, s.last_seq, s.report_instance_id, s.acked_report_seq,
		       s.title, s.title_state, s.pinned, s.archived, s.last_turn_sent_at,
		       s.completed_turn_id, s.completion_seq, s.read_completion_seq, s.created_at, s.closed_at, s.close_reason,
		       COALESCE(q.paused, false), COALESCE(q.error_code, 0), COALESCE(q.error_msg, ''),
		       COALESCE((SELECT t.id FROM conversation.turn t WHERE t.session_id = s.id AND t.status = $2 ORDER BY t.seq DESC LIMIT 1), ''),
		       COALESCE((SELECT COUNT(*) FROM conversation.session_submission sub WHERE sub.session_id = s.id AND sub.status = $3), 0)
		FROM conversation.session s
		LEFT JOIN conversation.session_queue q ON q.session_id = s.id
		WHERE s.id = $1
	`, id, contract.TurnStatusRunning, contract.SubmissionStatusQueued)
	sess, err := scanSession(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.Conversation{}, biz.ErrRecordNotFound
		}
		return contract.Conversation{}, fmt.Errorf("select session: %w", err)
	}
	return sess, nil
}

// ListSessions lists conversations for workspaceID ordered newest first.
func (r *Repository) ListSessions(ctx context.Context, workspaceID string, includeArchived bool, limit int) ([]contract.Conversation, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT s.id, s.workspace_id, s.sandbox_id, s.provider, s.cwd, s.model, s.reasoning_effort, s.speed,
		       s.permission_mode, s.active_native_session_id, s.last_seq, s.report_instance_id, s.acked_report_seq,
		       s.title, s.title_state, s.pinned, s.archived, s.last_turn_sent_at,
		       s.completed_turn_id, s.completion_seq, s.read_completion_seq, s.created_at, s.closed_at, s.close_reason,
		       COALESCE(q.paused, false), COALESCE(q.error_code, 0), COALESCE(q.error_msg, ''),
		       COALESCE((SELECT t.id FROM conversation.turn t WHERE t.session_id = s.id AND t.status = $4 ORDER BY t.seq DESC LIMIT 1), ''),
		       COALESCE((SELECT COUNT(*) FROM conversation.session_submission sub WHERE sub.session_id = s.id AND sub.status = $5), 0)
		FROM conversation.session s
		LEFT JOIN conversation.session_queue q ON q.session_id = s.id
		WHERE s.workspace_id = $1 AND ($2 OR s.archived = false)
		ORDER BY s.pinned DESC, COALESCE(s.last_turn_sent_at, s.created_at) DESC
		LIMIT $3
	`, workspaceID, includeArchived, limit, contract.TurnStatusRunning, contract.SubmissionStatusQueued)
	if err != nil {
		return nil, fmt.Errorf("list sessions: %w", err)
	}
	defer rows.Close()
	return collectSessions(rows)
}

// ListSessionsBySandbox returns all sessions assigned to sandboxID.
func (r *Repository) ListSessionsBySandbox(ctx context.Context, sandboxID string) ([]contract.Conversation, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT s.id, s.workspace_id, s.sandbox_id, s.provider, s.cwd, s.model, s.reasoning_effort, s.speed,
		       s.permission_mode, s.active_native_session_id, s.last_seq, s.report_instance_id, s.acked_report_seq,
		       s.title, s.title_state, s.pinned, s.archived, s.last_turn_sent_at,
		       s.completed_turn_id, s.completion_seq, s.read_completion_seq, s.created_at, s.closed_at, s.close_reason,
		       COALESCE(q.paused, false), COALESCE(q.error_code, 0), COALESCE(q.error_msg, ''),
		       COALESCE((SELECT t.id FROM conversation.turn t WHERE t.session_id = s.id AND t.status = $2 ORDER BY t.seq DESC LIMIT 1), ''),
		       COALESCE((SELECT COUNT(*) FROM conversation.session_submission sub WHERE sub.session_id = s.id AND sub.status = $3), 0)
		FROM conversation.session s
		LEFT JOIN conversation.session_queue q ON q.session_id = s.id
		WHERE s.sandbox_id = $1
	`, sandboxID, contract.TurnStatusRunning, contract.SubmissionStatusQueued)
	if err != nil {
		return nil, fmt.Errorf("list sessions by sandbox: %w", err)
	}
	defer rows.Close()
	return collectSessions(rows)
}

// UpdateSession applies partial patches to a conversation session.
func (r *Repository) UpdateSession(ctx context.Context, in *contract.UpdateInput, permCmd *biz.CommandRecord, now time.Time) (contract.Conversation, error) {
	titleState := ""
	if in.Title != nil {
		titleState = contract.TitleStateManual
	}
	err := r.inTx(ctx, "update session tx", func(ctx context.Context, tx pgx.Tx) error {
		var activeNativeID, oldMode string
		if err := tx.QueryRow(ctx, `
			SELECT active_native_session_id, permission_mode FROM conversation.session WHERE id = $1 FOR UPDATE
		`, in.ConversationID).Scan(&activeNativeID, &oldMode); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return biz.ErrRecordNotFound
			}
			return fmt.Errorf("lock session for update: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE conversation.session
			SET title = COALESCE($2, title),
			    title_state = CASE WHEN $3 <> '' THEN $3 ELSE title_state END,
			    pinned = COALESCE($4, pinned),
			    archived = COALESCE($5, archived),
			    provider = COALESCE($6, provider),
			    model = COALESCE($7, model),
			    reasoning_effort = COALESCE($8, reasoning_effort),
			    speed = COALESCE($9, speed),
			    permission_mode = COALESCE($10, permission_mode),
			    read_completion_seq = COALESCE($11, read_completion_seq)
			WHERE id = $1
		`, in.ConversationID, in.Title, titleState, in.Pinned, in.Archived, in.Provider, in.Model,
			in.ReasoningEffort, in.Speed, in.PermissionMode, in.ReadCompletionSeq); err != nil {
			return fmt.Errorf("update session: %w", err)
		}
		if permCmd == nil || in.PermissionMode == nil || *in.PermissionMode == oldMode || activeNativeID == "" {
			return nil
		}
		cmd := *permCmd
		cmd.NativeSessionID = activeNativeID
		return r.insertCommandLocked(ctx, tx, in.ConversationID, &cmd, now)
	})
	if err != nil {
		return contract.Conversation{}, err
	}
	return r.GetSession(ctx, in.ConversationID)
}

// DeleteSession writes closeCmd (when the session has an active native session) and deletes the
// session with its child rows in one transaction; the command has no foreign key and stays.
func (r *Repository) DeleteSession(ctx context.Context, id string, closeCmd *biz.CommandRecord, now time.Time) error {
	return r.inTx(ctx, "delete session tx", func(ctx context.Context, tx pgx.Tx) error {
		var activeNativeID string
		if err := tx.QueryRow(ctx, `SELECT active_native_session_id FROM conversation.session WHERE id = $1 FOR UPDATE`, id).Scan(&activeNativeID); err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return biz.ErrRecordNotFound
			}
			return fmt.Errorf("lock session for delete: %w", err)
		}
		if closeCmd != nil && activeNativeID != "" {
			cmd := *closeCmd
			cmd.NativeSessionID = activeNativeID
			if err := r.insertCommandLocked(ctx, tx, id, &cmd, now); err != nil {
				return err
			}
		}
		if _, err := tx.Exec(ctx, `DELETE FROM conversation.session WHERE id = $1`, id); err != nil {
			return fmt.Errorf("delete session: %w", err)
		}
		return nil
	})
}

// SubmitInput enqueues a submission and opens a running turn + outbox dispatch atomically when idle (C18).
func (r *Repository) SubmitInput(
	ctx context.Context,
	sessionID string,
	sub *biz.SubmissionRecord,
	newTurn *contract.Turn,
	msgID string,
	now time.Time,
) (started bool, lastSeq int64, err error) {
	inputJSON, err := json.Marshal(sub)
	if err != nil {
		return false, 0, fmt.Errorf("marshal submission input: %w", err)
	}
	err = r.inTx(ctx, "submit turn tx", func(ctx context.Context, tx pgx.Tx) error {
		wsID, curSeq, canStart, nextPos, prepErr := loadSubmitStateTx(ctx, tx, sessionID)
		if prepErr != nil {
			return prepErr
		}
		status := contract.SubmissionStatusQueued
		if canStart {
			status = contract.SubmissionStatusRunning
		}
		if _, execErr := tx.Exec(ctx, `
			INSERT INTO conversation.session_submission (id, workspace_id, session_id, position, input, context, system, status, created_at)
			VALUES ($1, $2, $3, $4, $5, '', false, $6, $7)
		`, sub.ID, wsID, sessionID, nextPos, string(inputJSON), status, now); execErr != nil {
			return fmt.Errorf("insert submission: %w", execErr)
		}
		if !canStart {
			started = false
			return nil
		}
		seq, openErr := r.openTurnLocked(ctx, tx, wsID, sessionID, curSeq, newTurn.ID, sub.ID, msgID, sub.Text, now)
		if openErr != nil {
			return openErr
		}
		started = true
		lastSeq = seq
		return nil
	})
	return started, lastSeq, err
}

// RecordSteerMessage appends a steered user message, its event and the steer command in one transaction.
func (r *Repository) RecordSteerMessage(ctx context.Context, sessionID, turnID, msgID, text string, cmd *biz.CommandRecord, now time.Time) (int64, error) {
	var seq int64
	err := r.inTx(ctx, "record steer message tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		if scanErr := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); scanErr != nil {
			return fmt.Errorf("lock session for steer: %w", scanErr)
		}
		seq = curSeq + 1
		if _, execErr := tx.Exec(ctx, `
			INSERT INTO conversation.message (id, workspace_id, session_id, turn_id, kind, text, steered, submission_id, seq, created_at)
			VALUES ($1, $2, $3, $4, 'user', $5, true, '', $6, $7)
		`, msgID, wsID, sessionID, turnID, text, seq, now); execErr != nil {
			return fmt.Errorf("insert steer message: %w", execErr)
		}
		if err := insertEventTx(ctx, tx, wsID, sessionID, seq, &turnID, "", "message.created", map[string]any{"message_id": msgID, "text": text, "steered": true}, now); err != nil {
			return err
		}
		if _, execErr := tx.Exec(ctx, `UPDATE conversation.session SET last_seq = $2 WHERE id = $1`, sessionID, seq); execErr != nil {
			return fmt.Errorf("bump session seq: %w", execErr)
		}
		return r.insertCommandLocked(ctx, tx, sessionID, cmd, now)
	})
	return seq, err
}

// RecordInteractionResponse persists a user's approval/question response, appends an event and
// writes the respond command (its native session comes from the interaction's turn).
func (r *Repository) RecordInteractionResponse(ctx context.Context, sessionID, interactionID, status, answerJSON string, cmd *biz.CommandRecord, now time.Time) (seq int64, err error) {
	err = r.inTx(ctx, "record interaction response tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		if scanErr := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); scanErr != nil {
			return fmt.Errorf("lock session for interaction: %w", scanErr)
		}
		var turnID string
		scanErr := tx.QueryRow(ctx, `
			UPDATE conversation.interaction
			SET status = $3, answer = $4, resolved_at = $5
			WHERE id = $1 AND session_id = $2 AND status = $6
			RETURNING turn_id
		`, interactionID, sessionID, status, answerJSON, now, contract.InteractionStatusPending).Scan(&turnID)
		if scanErr != nil {
			if errors.Is(scanErr, pgx.ErrNoRows) {
				return biz.ErrRecordNotFound
			}
			return fmt.Errorf("update interaction: %w", scanErr)
		}
		var nativeID string
		if scanErr := tx.QueryRow(ctx, `SELECT native_session_id FROM conversation.turn WHERE id = $1`, turnID).Scan(&nativeID); scanErr != nil {
			return fmt.Errorf("load interaction turn native id: %w", scanErr)
		}
		seq = curSeq + 1
		if err := insertEventTx(ctx, tx, wsID, sessionID, seq, &turnID, "", "interaction.resolved", map[string]any{"interaction_id": interactionID, "status": status}, now); err != nil {
			return err
		}
		if _, execErr := tx.Exec(ctx, `UPDATE conversation.session SET last_seq = $2 WHERE id = $1`, sessionID, seq); execErr != nil {
			return fmt.Errorf("bump session seq: %w", execErr)
		}
		respond := *cmd
		respond.TurnID = turnID
		respond.NativeSessionID = nativeID
		return r.insertCommandLocked(ctx, tx, sessionID, &respond, now)
	})
	return seq, err
}

// ListTurns lists turns in ascending sequence order.
func (r *Repository) ListTurns(ctx context.Context, sessionID string) ([]contract.Turn, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT id, workspace_id, session_id, seq, native_session_id, instance_id, status,
		       error_code, error_msg, input_tokens, cached_input_tokens, output_tokens,
		       reasoning_tokens, cost_usd, started_at, ended_at
		FROM conversation.turn
		WHERE session_id = $1
		ORDER BY seq ASC
	`, sessionID)
	if err != nil {
		return nil, fmt.Errorf("list turns: %w", err)
	}
	defer rows.Close()
	var out []contract.Turn
	for rows.Next() {
		t, scanErr := scanTurn(rows)
		if scanErr != nil {
			return nil, fmt.Errorf("scan turn: %w", scanErr)
		}
		out = append(out, t)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate turns: %w", err)
	}
	return out, nil
}

// GetTurn fetches a single turn by ID.
func (r *Repository) GetTurn(ctx context.Context, turnID string) (contract.Turn, error) {
	row := r.store.Pool().QueryRow(ctx, `
		SELECT id, workspace_id, session_id, seq, native_session_id, instance_id, status,
		       error_code, error_msg, input_tokens, cached_input_tokens, output_tokens,
		       reasoning_tokens, cost_usd, started_at, ended_at
		FROM conversation.turn
		WHERE id = $1
	`, turnID)
	t, err := scanTurn(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.Turn{}, biz.ErrRecordNotFound
		}
		return contract.Turn{}, fmt.Errorf("get turn: %w", err)
	}
	return t, nil
}

// GetRunningTurn returns the active running turn for sessionID if any.
func (r *Repository) GetRunningTurn(ctx context.Context, sessionID string) (contract.Turn, bool, error) {
	row := r.store.Pool().QueryRow(ctx, `
		SELECT id, workspace_id, session_id, seq, native_session_id, instance_id, status,
		       error_code, error_msg, input_tokens, cached_input_tokens, output_tokens,
		       reasoning_tokens, cost_usd, started_at, ended_at
		FROM conversation.turn
		WHERE session_id = $1 AND status = $2
		ORDER BY seq DESC LIMIT 1
	`, sessionID, contract.TurnStatusRunning)
	t, err := scanTurn(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.Turn{}, false, nil
		}
		return contract.Turn{}, false, fmt.Errorf("get running turn: %w", err)
	}
	return t, true, nil
}

// ListItems lists turn_item snapshots for a conversation (optionally filtered by turnID).
func (r *Repository) ListItems(ctx context.Context, sessionID, turnID string) ([]contract.TurnItem, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT session_id, item_id, turn_id, seq, kind, status, payload, updated_at
		FROM conversation.turn_item
		WHERE session_id = $1 AND ($2 = '' OR turn_id = $2)
		ORDER BY seq ASC
	`, sessionID, turnID)
	if err != nil {
		return nil, fmt.Errorf("list turn items: %w", err)
	}
	defer rows.Close()
	var out []contract.TurnItem
	for rows.Next() {
		var item contract.TurnItem
		if scanErr := rows.Scan(&item.ConversationID, &item.ItemID, &item.TurnID, &item.Seq, &item.Kind, &item.Status, &item.PayloadJSON, &item.UpdatedAt); scanErr != nil {
			return nil, fmt.Errorf("scan turn item: %w", scanErr)
		}
		out = append(out, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate turn items: %w", err)
	}
	return out, nil
}

// GetItem fetches one turn_item snapshot by (sessionID, itemID).
func (r *Repository) GetItem(ctx context.Context, sessionID, itemID string) (contract.TurnItem, error) {
	var item contract.TurnItem
	err := r.store.Pool().QueryRow(ctx, `
		SELECT session_id, item_id, turn_id, seq, kind, status, payload, updated_at
		FROM conversation.turn_item
		WHERE session_id = $1 AND item_id = $2
	`, sessionID, itemID).Scan(&item.ConversationID, &item.ItemID, &item.TurnID, &item.Seq, &item.Kind, &item.Status, &item.PayloadJSON, &item.UpdatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.TurnItem{}, biz.ErrRecordNotFound
		}
		return contract.TurnItem{}, fmt.Errorf("get turn item: %w", err)
	}
	return item, nil
}

// ListEvents reads durable conversation events after afterSeq.
func (r *Repository) ListEvents(ctx context.Context, sessionID string, afterSeq int64, limit int) ([]contract.Event, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT session_id, seq, COALESCE(turn_id, ''), item_id, type, payload, created_at
		FROM conversation.event
		WHERE session_id = $1 AND seq > $2
		ORDER BY seq ASC
		LIMIT $3
	`, sessionID, afterSeq, limit)
	if err != nil {
		return nil, fmt.Errorf("list events: %w", err)
	}
	defer rows.Close()
	var out []contract.Event
	for rows.Next() {
		var ev contract.Event
		if scanErr := rows.Scan(&ev.ConversationID, &ev.Seq, &ev.TurnID, &ev.ItemID, &ev.Type, &ev.PayloadJSON, &ev.CreatedAt); scanErr != nil {
			return nil, fmt.Errorf("scan event: %w", scanErr)
		}
		out = append(out, ev)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate events: %w", err)
	}
	return out, nil
}

// ListHistoryLines returns recent user messages and assistant_text items ordered by seq for recovery handoff (§7.6).
func (r *Repository) ListHistoryLines(ctx context.Context, sessionID string, limit int) ([]biz.HistoryLine, error) {
	rows, err := r.store.Pool().Query(ctx, `
		SELECT seq, role, body FROM (
			SELECT seq, 'user' AS role, text AS body
			FROM conversation.message
			WHERE session_id = $1
			UNION ALL
			SELECT seq, 'assistant' AS role, payload AS body
			FROM conversation.turn_item
			WHERE session_id = $1 AND kind = 'assistant_text'
		) h
		ORDER BY seq DESC
		LIMIT $2
	`, sessionID, limit)
	if err != nil {
		return nil, fmt.Errorf("list history lines: %w", err)
	}
	defer rows.Close()
	var rev []biz.HistoryLine
	for rows.Next() {
		var line biz.HistoryLine
		if scanErr := rows.Scan(&line.Seq, &line.Role, &line.Text); scanErr != nil {
			return nil, fmt.Errorf("scan history line: %w", scanErr)
		}
		if line.Role == "assistant" {
			line.Text = extractAssistantText(line.Text)
		}
		rev = append(rev, line)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate history lines: %w", err)
	}
	// Reverse to ascending seq order.
	for i, j := 0, len(rev)-1; i < j; i, j = i+1, j-1 {
		rev[i], rev[j] = rev[j], rev[i]
	}
	return rev, nil
}

// FirstUserMessageText fetches the earliest user message text for auto-title generation.
func (r *Repository) FirstUserMessageText(ctx context.Context, sessionID string) (string, error) {
	var text string
	err := r.store.Pool().QueryRow(ctx, `
		SELECT text FROM conversation.message
		WHERE session_id = $1
		ORDER BY seq ASC LIMIT 1
	`, sessionID).Scan(&text)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", nil
		}
		return "", fmt.Errorf("select first user message: %w", err)
	}
	return text, nil
}

// GetTurnSubmission loads the submission that started turnID (its first non-steered user message).
func (r *Repository) GetTurnSubmission(ctx context.Context, turnID string) (biz.SubmissionRecord, bool, error) {
	var raw string
	err := r.store.Pool().QueryRow(ctx, `
		SELECT s.input FROM conversation.message m
		JOIN conversation.session_submission s ON s.id = m.submission_id
		WHERE m.turn_id = $1 AND m.steered = false
		ORDER BY m.seq ASC LIMIT 1
	`, turnID).Scan(&raw)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return biz.SubmissionRecord{}, false, nil
		}
		return biz.SubmissionRecord{}, false, fmt.Errorf("select turn submission: %w", err)
	}
	var sub biz.SubmissionRecord
	if err := json.Unmarshal([]byte(raw), &sub); err != nil {
		return biz.SubmissionRecord{}, false, fmt.Errorf("decode turn submission: %w", err)
	}
	return sub, true, nil
}

// ResumeQueue unpauses the queue and starts the next queued submission if no turn is running.
func (r *Repository) ResumeQueue(ctx context.Context, sessionID, newTurnID string, now time.Time) (startedTurnID string, lastSeq int64, err error) {
	err = r.inTx(ctx, "resume queue tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		if scanErr := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); scanErr != nil {
			return fmt.Errorf("lock session for resume queue: %w", scanErr)
		}
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.session_queue
			SET paused = false, error_code = 0, error_msg = '', revision = revision + 1
			WHERE session_id = $1
		`, sessionID); execErr != nil {
			return fmt.Errorf("unpause session queue: %w", execErr)
		}
		tid, seq, advErr := r.advanceQueueLocked(ctx, tx, wsID, sessionID, curSeq, newTurnID, now)
		if advErr != nil {
			return advErr
		}
		startedTurnID = tid
		lastSeq = seq
		return nil
	})
	return startedTurnID, lastSeq, err
}

// ClearQueue deletes all queued (unstarted) submissions for sessionID.
func (r *Repository) ClearQueue(ctx context.Context, sessionID string) error {
	if _, err := r.store.Pool().Exec(ctx, `
		DELETE FROM conversation.session_submission
		WHERE session_id = $1 AND status = $2
	`, sessionID, contract.SubmissionStatusQueued); err != nil {
		return fmt.Errorf("clear queued submissions: %w", err)
	}
	return nil
}

// SetProviderPermission upserts the user's default permission mode for a provider.
func (r *Repository) SetProviderPermission(ctx context.Context, workspaceID, userID, provider, mode string) error {
	if _, err := r.store.Pool().Exec(ctx, `
		INSERT INTO conversation.provider_permission (workspace_id, user_id, provider, permission_mode)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (workspace_id, user_id, provider) DO UPDATE SET permission_mode = EXCLUDED.permission_mode
	`, workspaceID, userID, provider, mode); err != nil {
		return fmt.Errorf("upsert provider permission: %w", err)
	}
	return nil
}

// GetProviderPermission reads a user's saved provider permission mode.
func (r *Repository) GetProviderPermission(ctx context.Context, workspaceID, userID, provider string) (string, error) {
	var mode string
	err := r.store.Pool().QueryRow(ctx, `
		SELECT permission_mode FROM conversation.provider_permission
		WHERE workspace_id = $1 AND user_id = $2 AND provider = $3
	`, workspaceID, userID, provider).Scan(&mode)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", nil
		}
		return "", fmt.Errorf("select provider permission: %w", err)
	}
	return mode, nil
}

// GetNativeSession reads one native_session row by ID.
func (r *Repository) GetNativeSession(ctx context.Context, id string) (biz.NativeRecord, error) {
	var rec biz.NativeRecord
	err := r.store.Pool().QueryRow(ctx, `
		SELECT id, provider, home, native_ref, status, reason
		FROM conversation.native_session
		WHERE id = $1
	`, id).Scan(&rec.ID, &rec.Provider, &rec.Home, &rec.NativeRef, &rec.Status, &rec.Reason)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return biz.NativeRecord{}, biz.ErrRecordNotFound
		}
		return biz.NativeRecord{}, fmt.Errorf("get native session: %w", err)
	}
	return rec, nil
}

// PrepareTurnNative binds or creates a native_session for turnID and optionally retires the previous one.
func (r *Repository) PrepareTurnNative(
	ctx context.Context,
	sessionID, turnID, newNativeID, provider, home string,
	retireOld bool,
	reason, closeCmdID string,
	now time.Time,
) (nativeID, retiredID string, err error) {
	err = r.inTx(ctx, "prepare turn native tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID, curActive string
		if scanErr := tx.QueryRow(ctx, `SELECT workspace_id, active_native_session_id FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curActive); scanErr != nil {
			return fmt.Errorf("lock session for native prep: %w", scanErr)
		}
		nativeID, retiredID, err = ensureNativeSessionTx(ctx, tx, wsID, sessionID, curActive, newNativeID, provider, home, retireOld, reason, now)
		if err != nil {
			return err
		}
		if _, execErr := tx.Exec(ctx, `UPDATE conversation.turn SET native_session_id = $2 WHERE id = $1`, turnID, nativeID); execErr != nil {
			return fmt.Errorf("bind turn native session: %w", execErr)
		}
		if retiredID == "" || closeCmdID == "" {
			return nil
		}
		// Close the retired native session on the sandbox; this command comes before the turn's.
		return r.insertCommandLocked(ctx, tx, sessionID, &biz.CommandRecord{
			ID:              closeCmdID,
			Kind:            contract.CommandKindClose,
			NativeSessionID: retiredID,
			Payload:         "{}",
		}, now)
	})
	return nativeID, retiredID, err
}

func ensureNativeSessionTx(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID, curActive, newNativeID, provider, home string,
	retireOld bool,
	reason string,
	now time.Time,
) (nativeID, retiredID string, err error) {
	if curActive == newNativeID {
		return curActive, "", nil
	}
	if retireOld && curActive != "" {
		retiredID = curActive
		if _, execErr := tx.Exec(ctx, `UPDATE conversation.native_session SET status = $2 WHERE id = $1`, curActive, contract.NativeStatusRetired); execErr != nil {
			return "", "", fmt.Errorf("retire native session: %w", execErr)
		}
	}
	if _, execErr := tx.Exec(ctx, `
		INSERT INTO conversation.native_session (id, workspace_id, session_id, provider, home, native_ref, status, reason, created_at)
		VALUES ($1, $2, $3, $4, $5, '', $6, $7, $8)
	`, newNativeID, wsID, sessionID, provider, home, contract.NativeStatusPending, reason, now); execErr != nil {
		return "", "", fmt.Errorf("insert native session: %w", execErr)
	}
	if _, execErr := tx.Exec(ctx, `UPDATE conversation.session SET active_native_session_id = $2 WHERE id = $1`, sessionID, newNativeID); execErr != nil {
		return "", "", fmt.Errorf("update active native session: %w", execErr)
	}
	return newNativeID, retiredID, nil
}

// MarkTitleGenerating atomically transitions title_state from pending to generating.
func (r *Repository) MarkTitleGenerating(ctx context.Context, sessionID string) (bool, error) {
	tag, err := r.store.Pool().Exec(ctx, `
		UPDATE conversation.session
		SET title_state = $3
		WHERE id = $1 AND title_state = $2
	`, sessionID, contract.TitleStatePending, contract.TitleStateGenerating)
	if err != nil {
		return false, fmt.Errorf("claim title generation: %w", err)
	}
	return tag.RowsAffected() > 0, nil
}

// ApplyGeneratedTitle updates the session title and records a conversation.updated event.
func (r *Repository) ApplyGeneratedTitle(ctx context.Context, sessionID, title string, now time.Time) (int64, error) {
	var seq int64
	err := r.inTx(ctx, "apply generated title tx", func(ctx context.Context, tx pgx.Tx) error {
		var wsID string
		var curSeq int64
		if scanErr := tx.QueryRow(ctx, `SELECT workspace_id, last_seq FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq); scanErr != nil {
			return fmt.Errorf("lock session for title: %w", scanErr)
		}
		seq = curSeq + 1
		if _, execErr := tx.Exec(ctx, `
			UPDATE conversation.session
			SET title = $2, title_state = $3, last_seq = $4
			WHERE id = $1
		`, sessionID, title, contract.TitleStateGenerated, seq); execErr != nil {
			return fmt.Errorf("update generated title: %w", execErr)
		}
		return insertEventTx(ctx, tx, wsID, sessionID, seq, nil, "", "conversation.updated", map[string]any{"title": title}, now)
	})
	return seq, err
}

// PurgeEventsBefore removes expired durable change-log events (§7.3).
func (r *Repository) PurgeEventsBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	tag, err := r.store.Pool().Exec(ctx, `DELETE FROM conversation.event WHERE created_at < $1`, cutoff)
	if err != nil {
		return 0, fmt.Errorf("purge expired events: %w", err)
	}
	return tag.RowsAffected(), nil
}

func (r *Repository) inTx(ctx context.Context, op string, fn func(context.Context, pgx.Tx) error) error {
	if err := r.store.InTx(ctx, fn); err != nil {
		return fmt.Errorf("%s: %w", op, err)
	}
	return nil
}

func loadSubmitStateTx(ctx context.Context, tx pgx.Tx, sessionID string) (wsID string, curSeq int64, canStart bool, nextPos int64, err error) {
	var closedAt *time.Time
	if err = tx.QueryRow(ctx, `SELECT workspace_id, last_seq, closed_at FROM conversation.session WHERE id = $1 FOR UPDATE`, sessionID).Scan(&wsID, &curSeq, &closedAt); err != nil {
		return "", 0, false, 0, fmt.Errorf("lock session for submit: %w", err)
	}
	if closedAt != nil {
		return "", 0, false, 0, biz.ErrSessionClosed
	}
	var paused bool
	if scanErr := tx.QueryRow(ctx, `SELECT paused FROM conversation.session_queue WHERE session_id = $1`, sessionID).Scan(&paused); scanErr != nil && !errors.Is(scanErr, pgx.ErrNoRows) {
		return "", 0, false, 0, fmt.Errorf("read session queue: %w", scanErr)
	}
	var runningCount int
	if err = tx.QueryRow(ctx, `SELECT COUNT(*) FROM conversation.turn WHERE session_id = $1 AND status = $2`, sessionID, contract.TurnStatusRunning).Scan(&runningCount); err != nil {
		return "", 0, false, 0, fmt.Errorf("count running turns: %w", err)
	}
	if err = tx.QueryRow(ctx, `SELECT COALESCE(MAX(position), 0) + 1 FROM conversation.session_submission WHERE session_id = $1`, sessionID).Scan(&nextPos); err != nil {
		return "", 0, false, 0, fmt.Errorf("next submission position: %w", err)
	}
	return wsID, curSeq, runningCount == 0 && !paused, nextPos, nil
}

func (r *Repository) openTurnLocked(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	turnID, subID, msgID, text string,
	now time.Time,
) (int64, error) {
	var nextTurnSeq int64
	if err := tx.QueryRow(ctx, `SELECT COALESCE(MAX(seq), 0) + 1 FROM conversation.turn WHERE session_id = $1`, sessionID).Scan(&nextTurnSeq); err != nil {
		return 0, fmt.Errorf("next turn seq: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO conversation.turn (
			id, workspace_id, session_id, seq, native_session_id, instance_id, status,
			error_code, error_msg, interrupt_requested_at, interrupt_code,
			input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, cost_usd,
			context_tokens, context_limit, context_model, started_at, ended_at
		) VALUES (
			$1, $2, $3, $4, '', '', $5,
			0, '', NULL, 0,
			0, 0, 0, 0, 0,
			0, NULL, '', $6, NULL
		)
	`, turnID, wsID, sessionID, nextTurnSeq, contract.TurnStatusRunning, now); err != nil {
		return 0, fmt.Errorf("insert turn: %w", err)
	}
	seq := curSeq + 1
	if err := insertEventTx(ctx, tx, wsID, sessionID, seq, &turnID, "", "turn.started", map[string]any{"turn_id": turnID}, now); err != nil {
		return 0, err
	}
	if msgID != "" {
		seq++
		if _, err := tx.Exec(ctx, `
			INSERT INTO conversation.message (id, workspace_id, session_id, turn_id, kind, text, steered, submission_id, seq, created_at)
			VALUES ($1, $2, $3, $4, 'user', $5, false, $6, $7, $8)
		`, msgID, wsID, sessionID, turnID, text, subID, seq, now); err != nil {
			return 0, fmt.Errorf("insert turn user message: %w", err)
		}
		if err := insertEventTx(ctx, tx, wsID, sessionID, seq, &turnID, "", "message.created", map[string]any{
			"message_id":    msgID,
			"submission_id": subID,
			"text":          text,
			"steered":       false,
		}, now); err != nil {
			return 0, err
		}
	}
	if _, err := tx.Exec(ctx, `UPDATE conversation.session SET last_seq = $2, last_turn_sent_at = $3 WHERE id = $1`, sessionID, seq, now); err != nil {
		return 0, fmt.Errorf("update session seq: %w", err)
	}
	if r.outbox != nil {
		if err := r.outbox.EnqueueTx(ctx, tx, contract.OutboxTopicDispatchTurn, turnID, map[string]string{
			"conversation_id": sessionID,
			"turn_id":         turnID,
		}); err != nil {
			return 0, fmt.Errorf("enqueue dispatch_turn outbox: %w", err)
		}
	}
	return seq, nil
}

func (r *Repository) advanceQueueLocked(
	ctx context.Context,
	tx pgx.Tx,
	wsID, sessionID string,
	curSeq int64,
	nextTurnID string,
	now time.Time,
) (startedTurnID string, lastSeq int64, err error) {
	var paused bool
	if scanErr := tx.QueryRow(ctx, `SELECT paused FROM conversation.session_queue WHERE session_id = $1`, sessionID).Scan(&paused); scanErr == nil && paused {
		return "", curSeq, nil
	}
	var running int
	if scanErr := tx.QueryRow(ctx, `SELECT COUNT(*) FROM conversation.turn WHERE session_id = $1 AND status = $2`, sessionID, contract.TurnStatusRunning).Scan(&running); scanErr != nil {
		return "", curSeq, fmt.Errorf("count running turns: %w", scanErr)
	}
	if running > 0 {
		return "", curSeq, nil
	}
	var subID, inputRaw string
	scanErr := tx.QueryRow(ctx, `
		SELECT id, input FROM conversation.session_submission
		WHERE session_id = $1 AND status = $2
		ORDER BY position ASC LIMIT 1
	`, sessionID, contract.SubmissionStatusQueued).Scan(&subID, &inputRaw)
	if scanErr != nil {
		if errors.Is(scanErr, pgx.ErrNoRows) {
			return "", curSeq, nil
		}
		return "", curSeq, fmt.Errorf("select next queued submission: %w", scanErr)
	}
	if _, execErr := tx.Exec(ctx, `UPDATE conversation.session_submission SET status = $2 WHERE id = $1`, subID, contract.SubmissionStatusRunning); execErr != nil {
		return "", curSeq, fmt.Errorf("mark submission running: %w", execErr)
	}
	var sub biz.SubmissionRecord
	_ = json.Unmarshal([]byte(inputRaw), &sub) //nolint:errcheck // best-effort decode for user message text
	seq, openErr := r.openTurnLocked(ctx, tx, wsID, sessionID, curSeq, nextTurnID, subID, subID, sub.Text, now)
	if openErr != nil {
		return "", curSeq, openErr
	}
	return nextTurnID, seq, nil
}

func insertEventTx(ctx context.Context, tx pgx.Tx, wsID, sessionID string, seq int64, turnID *string, itemID, eventType string, payload any, now time.Time) error {
	var payloadStr string
	switch v := payload.(type) {
	case string:
		payloadStr = v
	default:
		raw, err := json.Marshal(v)
		if err != nil {
			return fmt.Errorf("marshal conversation event: %w", err)
		}
		payloadStr = string(raw)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO conversation.event (session_id, seq, workspace_id, turn_id, item_id, type, payload, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`, sessionID, seq, wsID, turnID, itemID, eventType, payloadStr, now); err != nil {
		return fmt.Errorf("insert conversation event: %w", err)
	}
	return nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanSession(row rowScanner) (contract.Conversation, error) {
	var s contract.Conversation
	err := row.Scan(
		&s.ID, &s.WorkspaceID, &s.SandboxID, &s.Provider, &s.Cwd, &s.Model, &s.ReasoningEffort, &s.Speed,
		&s.PermissionMode, &s.ActiveNativeSessionID, &s.LastSeq, &s.ReportInstanceID, &s.AckedReportSeq,
		&s.Title, &s.TitleState, &s.Pinned, &s.Archived, &s.LastTurnSentAt,
		&s.CompletedTurnID, &s.CompletionSeq, &s.ReadCompletionSeq, &s.CreatedAt, &s.ClosedAt, &s.CloseReason,
		&s.QueuePaused, &s.QueueErrorCode, &s.QueueErrorMsg, &s.RunningTurnID, &s.QueuedCount,
	)
	if err != nil {
		return s, fmt.Errorf("scan session row: %w", err)
	}
	return s, nil
}

func collectSessions(rows pgx.Rows) ([]contract.Conversation, error) {
	var out []contract.Conversation
	for rows.Next() {
		s, err := scanSession(rows)
		if err != nil {
			return nil, fmt.Errorf("scan session: %w", err)
		}
		out = append(out, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate sessions: %w", err)
	}
	return out, nil
}

func scanTurn(row rowScanner) (contract.Turn, error) {
	var t contract.Turn
	err := row.Scan(
		&t.ID, &t.WorkspaceID, &t.ConversationID, &t.Seq, &t.NativeSessionID, &t.InstanceID, &t.Status,
		&t.ErrorCode, &t.ErrorMsg, &t.InputTokens, &t.CachedInputTokens, &t.OutputTokens,
		&t.ReasoningTokens, &t.CostUSD, &t.StartedAt, &t.EndedAt,
	)
	if err != nil {
		return t, fmt.Errorf("scan turn row: %w", err)
	}
	return t, nil
}

func extractAssistantText(payloadJSON string) string {
	var obj struct {
		Text string `json:"text"`
	}
	if err := json.Unmarshal([]byte(payloadJSON), &obj); err != nil {
		return ""
	}
	return obj.Text
}
