package conversation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/shared/errs"
)

// creation is a validated CreateConversation request.
type creation struct {
	provider contract.Provider
	settings contract.Settings
	receipt  session.Receipt
	first    json.RawMessage
	item     *contract.SubmitItem
	cwd      string
}

// CreateConversation creates a main session in the default workspace, optionally with its first
// submission in the same transaction (B16). A repeated request ID with the same content returns
// the existing session and its first submission (even when it is now archived); different
// content fails with errs.ErrInvalidArgument. The summary is pushed and the first turn is
// delivered after commit.
func (e *Engine) CreateConversation(ctx context.Context, input *contract.CreateInput) (contract.CreateResult, error) {
	c, err := e.validateCreate(input)
	if err != nil {
		return contract.CreateResult{}, fmt.Errorf("create conversation: %w", err)
	}
	var out contract.CreateResult
	err = e.tx.InTx(ctx, func(ctx context.Context) error {
		id, found, err := e.createdSession(ctx, c.receipt)
		if err != nil {
			return err
		}
		if !found {
			if id, err = e.insertMain(ctx, c); err != nil {
				return err
			}
		}
		if out.Submit, err = e.submitFirst(ctx, id, c, !found); err != nil {
			return err
		}
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		out.Conversation, err = e.summaryOf(ctx, &row)
		return err
	})
	if err != nil {
		return contract.CreateResult{}, fmt.Errorf("create conversation: %w", err)
	}
	return out, nil
}

// validateCreate checks the provider, settings, request ID and first item, fingerprints the
// request and resolves the default workspace.
func (e *Engine) validateCreate(input *contract.CreateInput) (*creation, error) {
	if input == nil || !session.ValidProvider(input.Provider, e.providers) {
		return nil, fmt.Errorf("create a conversation for an unregistered provider: %w", errs.ErrInvalidArgument)
	}
	settings, err := session.MergeSettings(session.DefaultSettings(), input.Settings)
	if err != nil {
		return nil, fmt.Errorf("validate conversation settings: %w", err)
	}
	c := &creation{provider: input.Provider, settings: settings}
	if input.First != nil {
		item, err := queue.DecodeUserItem(*input.First)
		if err != nil {
			return nil, fmt.Errorf("decode first submission: %w", err)
		}
		if c.first, err = queue.EncodeItem(&item); err != nil {
			return nil, fmt.Errorf("encode first submission: %w", err)
		}
		c.item = &item
	}
	if c.receipt, err = session.NewReceipt(input.RequestID, session.CreatePayload{
		Provider: c.provider, Settings: settings, First: c.item,
	}); err != nil {
		return nil, fmt.Errorf("fingerprint conversation creation: %w", err)
	}
	if e.workspace == nil {
		return nil, fmt.Errorf("resolve default workspace: %w", errs.ErrInternal)
	}
	if c.cwd, err = e.workspace(); err != nil {
		return nil, fmt.Errorf("resolve default workspace: %w", err)
	}
	return c, nil
}

// createdSession finds the session a request ID already created and verifies its fingerprint.
func (e *Engine) createdSession(ctx context.Context, receipt session.Receipt) (string, bool, error) {
	if !receipt.Valid() {
		return "", false, nil
	}
	row, found, err := e.repo.SessionForRequest(ctx, receipt.ID)
	if err != nil {
		return "", false, fmt.Errorf("read creation receipt: %w", err)
	}
	if !found {
		return "", false, nil
	}
	if err := receipt.Verify(row.RequestFingerprint); err != nil {
		return "", false, fmt.Errorf("verify creation receipt: %w", err)
	}
	return row.ID, true, nil
}

// insertMain inserts a main session; the creation hook decides its agent.
func (e *Engine) insertMain(ctx context.Context, c *creation) (string, error) {
	id, err := e.newID()
	if err != nil {
		return "", err
	}
	created, err := e.Creation(ctx, contract.CreationInput{Kind: contract.KindMain, Provider: c.provider})
	if err != nil {
		return "", err
	}
	now := e.clock.Now().UnixMilli()
	row := SessionRow{
		ID: id, AgentID: created.AgentID, Provider: c.provider, Cwd: c.cwd, Settings: c.settings,
		LastTurnSentAt: now, ClientRequestID: c.receipt.ID, RequestFingerprint: c.receipt.Fingerprint, CreatedAt: now,
	}
	if err := e.repo.InsertSession(ctx, &row); err != nil {
		return "", fmt.Errorf("insert conversation: %w", err)
	}
	return id, nil
}

// submitFirst submits the first item under the creation's request ID; a new session's summary
// is pushed even without one.
func (e *Engine) submitFirst(ctx context.Context, id string, c *creation, created bool) (*contract.SubmitResult, error) {
	var out *contract.SubmitResult
	err := e.change(ctx, id, func(u *unit) error {
		u.summary = created
		if c.first == nil {
			return nil
		}
		if err := e.checkReferences(u.ctx, &u.row, c.item); err != nil {
			return err
		}
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		result, err := q.Submit(u.ctx, &queue.Submit{Item: c.first, RequestID: c.receipt.ID, CheckArchived: true})
		if err != nil {
			return fmt.Errorf("queue first submission: %w", err)
		}
		out = &result
		return nil
	})
	if errors.Is(err, contract.ErrNotFound) {
		return nil, fmt.Errorf("read created conversation: %w", errs.ErrInternal)
	}
	return out, err
}
