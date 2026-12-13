package conversation

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// ReadResult reads a turn's status, reason and last non-empty assistant text (bounded by
// MaxResultBytes); a turn that is not in the session fails with contract.ErrTurnNotFound.
func (e *Engine) ReadResult(ctx context.Context, sessionID, turnID string) (contract.Result, error) {
	var out contract.Result
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		t, err := e.modelTurn(ctx, sessionID, turnID)
		if err != nil {
			return err
		}
		text := ""
		row, ok, err := e.repo.LastAssistantText(ctx, sessionID, turnID)
		if err != nil {
			return fmt.Errorf("read turn reply: %w", err)
		}
		if ok {
			item, err := decodeItem(&row)
			if err != nil {
				return err
			}
			if item.Text != nil {
				text = *item.Text
			}
		}
		out = turn.ResultOf(t.Status, t.Reason, text)
		return nil
	})
	if err != nil {
		return contract.Result{}, fmt.Errorf("read turn result: %w", err)
	}
	return out, nil
}

// ListSteps pages a turn's top-level command, file_change and tool_call items after the step ID
// after (exclusive), at most MaxSteps. An unknown turn fails with contract.ErrTurnNotFound and an
// unknown after with contract.ErrStepNotFound.
func (e *Engine) ListSteps(ctx context.Context, sessionID, turnID, after string, limit int32) (contract.StepPage, error) {
	if limit <= 0 || limit > contract.MaxSteps {
		limit = contract.MaxSteps
	}
	var out contract.StepPage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.modelTurn(ctx, sessionID, turnID); err != nil {
			return err
		}
		afterSeq, err := e.stepCursor(ctx, sessionID, turnID, after)
		if err != nil {
			return err
		}
		rows, err := e.repo.TurnSteps(ctx, sessionID, turnID, afterSeq, int64(limit)+1)
		if err != nil {
			return fmt.Errorf("read turn steps: %w", err)
		}
		items := make([]contract.Item, 0, len(rows))
		for i := range rows {
			item, err := decodeItem(&rows[i])
			if err != nil {
				return err
			}
			items = append(items, item)
		}
		out, err = turn.StepPage(items, "", limit)
		return wrapNonNil("page turn steps", err)
	})
	if err != nil {
		return contract.StepPage{}, fmt.Errorf("list turn steps: %w", err)
	}
	return out, nil
}

// stepCursor resolves the step ID after to its item seq within the turn; "" is the start.
func (e *Engine) stepCursor(ctx context.Context, sessionID, turnID, after string) (int64, error) {
	if after == "" {
		return 0, nil
	}
	row, ok, err := e.repo.Item(ctx, sessionID, after)
	if err != nil {
		return 0, fmt.Errorf("read step cursor: %w", err)
	}
	if !ok || row.TurnID != turnID {
		return 0, contract.ErrStepNotFound
	}
	return row.Seq, nil
}

// ReadStep reads one step with its output, input, result and each change's diff bounded by
// MaxDetailBytes; an unknown item or one that is not a step fails with contract.ErrStepNotFound.
func (e *Engine) ReadStep(ctx context.Context, sessionID, itemID string) (contract.StepDetail, error) {
	var out contract.StepDetail
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, ok, err := e.repo.Item(ctx, sessionID, itemID)
		if err != nil {
			return fmt.Errorf("read step: %w", err)
		}
		if !ok {
			return contract.ErrStepNotFound
		}
		item, err := decodeItem(&row)
		if err != nil {
			return err
		}
		if !turn.IsStep(&item) {
			return contract.ErrStepNotFound
		}
		out = turn.StepDetailOf(&item)
		if item.Changes != nil {
			for _, change := range *item.Changes {
				change.Diff = turn.Bounded(change.Diff, contract.MaxDetailBytes)
				out.Changes = append(out.Changes, change)
			}
		}
		return nil
	})
	if err != nil {
		return contract.StepDetail{}, fmt.Errorf("read turn step: %w", err)
	}
	return out, nil
}

// ReadTurnMessages reads the messages of one turn in seq order; a turn that is not in the session
// fails with contract.ErrTurnNotFound.
func (e *Engine) ReadTurnMessages(ctx context.Context, sessionID, turnID string) ([]contract.Message, error) {
	var out []contract.Message
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.modelTurn(ctx, sessionID, turnID); err != nil {
			return err
		}
		var err error
		out, err = e.messagesOf(ctx, sessionID, []string{turnID})
		return err
	})
	if err != nil {
		return nil, fmt.Errorf("read turn messages: %w", err)
	}
	if out == nil {
		out = []contract.Message{}
	}
	return out, nil
}

// modelTurn reads a turn of a session for model-facing reads.
func (e *Engine) modelTurn(ctx context.Context, sessionID, turnID string) (TurnRow, error) {
	if sessionID == "" || turnID == "" {
		return TurnRow{}, contract.ErrTurnNotFound
	}
	t, ok, err := e.repo.Turn(ctx, sessionID, turnID)
	if err != nil {
		return t, fmt.Errorf("read turn: %w", err)
	}
	if !ok {
		return t, contract.ErrTurnNotFound
	}
	return t, nil
}

func decodeItem(row *ItemRow) (contract.Item, error) {
	var item contract.Item
	if err := json.Unmarshal([]byte(row.Payload), &item); err != nil {
		return item, fmt.Errorf("decode item %s: %w", row.ItemID, err)
	}
	return item, nil
}
