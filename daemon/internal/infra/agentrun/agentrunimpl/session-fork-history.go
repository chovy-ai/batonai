package agentrunimpl

import (
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
)

func (s *Sessions) copyForkHistory(tx *change, sourceID string, end int64) (string, error) {
	var cursor int64
	var preview string
	for cursor < end {
		turns, err := tx.q.ForkTurns(tx.ctx, db.ForkTurnsParams{
			SessionID: sourceID, AfterIndex: cursor, ThroughIndex: end,
		})
		if err != nil {
			return "", fmt.Errorf("list fork source turns: %w", err)
		}
		if len(turns) == 0 {
			return "", fmt.Errorf("source fork boundary disappeared: %w", agentrun.ErrForkFailed)
		}
		for i := range turns {
			source := &turns[i]
			prompt, err := s.copyForkTurn(tx, source)
			if err != nil {
				return "", err
			}
			if prompt != "" {
				preview = prompt
			}
			cursor = source.Seq
		}
	}
	return preview, nil
}

func (s *Sessions) copyForkTurn(tx *change, source *db.Turn) (string, error) {
	id, err := s.id()
	if err != nil {
		return "", err
	}
	turn := *source
	turn.ID, turn.SessionID, turn.LastTurnSeq = id, tx.row.ID, 0
	if err := tx.q.InsertTurn(tx.ctx, db.InsertTurnParams{
		ID: id, SessionID: tx.row.ID, Seq: turn.Seq, StartedAt: turn.StartedAt,
	}); err != nil {
		return "", fmt.Errorf("insert fork turn: %w", err)
	}
	prompt, messages, err := s.copyForkMessages(tx, source.ID, id)
	if err != nil {
		return "", err
	}
	if err := s.copyForkInteractions(tx, source.ID, &turn); err != nil {
		return "", err
	}
	if err := s.copyForkEvents(tx, source, &turn, messages); err != nil {
		return "", err
	}
	return prompt, saveTurn(tx, &turn)
}

func (s *Sessions) copyForkMessages(tx *change, sourceID, turnID string) (string, map[string]string, error) {
	rows, err := tx.q.TurnMessages(tx.ctx, sourceID)
	if err != nil {
		return "", nil, fmt.Errorf("read fork messages: %w", err)
	}
	var prompt string
	ids := make(map[string]string, len(rows))
	for i := range rows {
		row := &rows[i]
		id, err := s.copyForkMessage(tx, row, turnID)
		if err != nil {
			return "", nil, err
		}
		ids[row.ID] = id
		if row.Role == agentrun.RoleUser {
			prompt = row.Text
		}
	}
	return prompt, ids, nil
}

func (s *Sessions) copyForkMessage(tx *change, row *db.Message, turnID string) (string, error) {
	id, err := s.id()
	if err != nil {
		return "", err
	}
	if err := tx.q.InsertMessage(tx.ctx, db.InsertMessageParams{
		ID: id, SessionID: tx.row.ID, TurnID: turnID, Role: row.Role, Text: row.Text, Paths: row.Paths,
		Steered: row.Steered, Kind: row.Kind, CreatedAt: row.CreatedAt,
	}); err != nil {
		return "", fmt.Errorf("insert fork message: %w", err)
	}
	files, err := tx.q.MessageFiles(tx.ctx, row.ID)
	if err != nil {
		return "", fmt.Errorf("read fork attachments: %w", err)
	}
	for _, file := range files {
		if err := s.files.Retain(tx.ctx, file.FileID, sessionOwner(tx.row.ID)); err != nil {
			return "", fmt.Errorf("retain fork attachment: %w", err)
		}
		file.MessageID = id
		if err := tx.q.InsertMessageFile(tx.ctx, db.InsertMessageFileParams(file)); err != nil {
			return "", fmt.Errorf("insert fork attachment: %w", err)
		}
	}
	return id, nil
}

func (s *Sessions) copyForkInteractions(tx *change, sourceID string, turn *db.Turn) error {
	rows, err := tx.q.TurnInteractions(tx.ctx, sourceID)
	if err != nil {
		return fmt.Errorf("read fork interactions: %w", err)
	}
	for i := range rows {
		if err := s.copyForkInteraction(tx, &rows[i], turn); err != nil {
			return err
		}
	}
	return nil
}

func (s *Sessions) copyForkInteraction(tx *change, row *db.Interaction, turn *db.Turn) error {
	id, err := s.id()
	if err != nil {
		return err
	}
	if err := tx.q.InsertInteraction(tx.ctx, db.InsertInteractionParams{
		ID: id, SessionID: tx.row.ID, TurnID: turn.ID, ItemID: row.ItemID, Kind: row.Kind,
		Payload: row.Payload, CreatedAt: row.CreatedAt,
	}); err != nil {
		return fmt.Errorf("insert fork interaction: %w", err)
	}
	status, resolved := row.Status, row.ResolvedAt
	if status == string(agentrun.InteractionPending) {
		status, resolved = string(agentrun.InteractionCancelled), turn.EndedAt
	}
	if err := tx.q.SaveInteraction(tx.ctx, db.SaveInteractionParams{
		ID: id, Status: status, Answer: row.Answer, ResolvedAt: resolved,
	}); err != nil {
		return fmt.Errorf("close fork interaction: %w", err)
	}
	return nil
}

func (s *Sessions) copyForkEvents(tx *change, source, target *db.Turn, messages map[string]string) error {
	rows, err := tx.q.TurnEvents(tx.ctx, db.TurnEventsParams{
		SessionID: source.SessionID, TurnID: stringValue(source.ID),
	})
	if err != nil {
		return fmt.Errorf("read fork events: %w", err)
	}
	finalItems := make(map[string]bool)
	for i := range rows {
		row := &rows[i]
		if row.Type == string(agentrun.EventItemCompleted) {
			finalItems[row.ItemID.String] = true
		}
	}
	for i := range rows {
		if err := s.copyForkEvent(tx, target, &rows[i], messages, finalItems); err != nil {
			return err
		}
	}
	return nil
}

func (s *Sessions) copyForkEvent(tx *change, turn *db.Turn, row *db.Event, messages map[string]string, finalItems map[string]bool) error {
	switch row.Type {
	case string(agentrun.EventInteractionRequested), string(agentrun.EventInteractionResolved):
		// Historical interactions are restored from the copied terminal rows.
		return nil
	case string(agentrun.EventTurnStarted), string(agentrun.EventTurnCompleted), agentrun.EventMessageCreated:
		if err := remapForkPayload(row, turn.ID, messages); err != nil {
			return err
		}
	case string(agentrun.EventItemStarted), string(agentrun.EventItemUpdated), string(agentrun.EventItemCompleted):
		if err := s.retainForkItem(tx, row, finalItems); err != nil {
			return err
		}
	}
	tx.row.LastSeq++
	turn.LastTurnSeq++
	row.Seq, row.SessionID, row.TurnID, row.TurnSeq = tx.row.LastSeq, tx.row.ID, stringValue(turn.ID), intValue(turn.LastTurnSeq)
	if err := tx.q.InsertEvent(tx.ctx, db.InsertEventParams(*row)); err != nil {
		return fmt.Errorf("append copied fork event: %w", err)
	}
	return nil
}

func remapForkPayload(row *db.Event, turnID string, messages map[string]string) error {
	var payload map[string]any
	if err := json.Unmarshal([]byte(row.Payload), &payload); err != nil {
		return fmt.Errorf("decode fork event payload: %w", err)
	}
	payload["turn_id"] = turnID
	if original, ok := payload["message_id"].(string); ok {
		payload["message_id"], payload["submission_id"] = messages[original], ""
	}
	encoded, err := encode(payload)
	if err != nil {
		return err
	}
	row.Payload = encoded
	return nil
}

func (s *Sessions) retainForkItem(tx *change, row *db.Event, finalItems map[string]bool) error {
	var item agentrun.Item
	if err := json.Unmarshal([]byte(row.Payload), &item); err != nil {
		return fmt.Errorf("decode fork item: %w", err)
	}
	if item.FileID != "" {
		if err := s.files.Retain(tx.ctx, item.FileID, sessionOwner(tx.row.ID)); err != nil {
			return fmt.Errorf("retain copied fork image: %w", err)
		}
	}
	if item.Kind == agentrun.ItemBackgroundTask && !finalItems[item.ID] {
		item.Status = agentrun.ItemCancelled
		encoded, err := encode(item)
		if err != nil {
			return err
		}
		row.Payload, row.Type, row.Final = encoded, string(agentrun.EventItemCompleted), 1
	}
	return nil
}
