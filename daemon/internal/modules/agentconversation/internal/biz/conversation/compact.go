package conversation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	"github.com/chovy-ai/batonai/shared/errs"
)

// CompactText is the provider input of a compaction turn.
const CompactText = "/compact"

// CompactConversation opens a compaction turn without a message (B16): the same request ID
// returns the turn it opened. It requires a root that is not archived (contract.ErrArchived),
// and an idle session whose active native session has a native reference and no send-now
// target (contract.ErrCompactionUnavailable). The turn's launch comes from the turn sources with
// Compact set; last_turn_sent_at is not bumped. Delivery happens after commit.
func (e *Engine) CompactConversation(ctx context.Context, id, requestID string) (string, error) {
	if requestID == "" || len(requestID) > contract.MaxRequestID {
		return "", fmt.Errorf("compact conversation: %w", errs.ErrInvalidArgument)
	}
	var turnID string
	err := e.change(ctx, id, func(u *unit) error {
		existing, ok, err := u.repo.TurnForRequest(u.ctx, id, requestID)
		if err != nil {
			return fmt.Errorf("read compaction receipt: %w", err)
		}
		if ok {
			turnID = existing.ID
			return nil
		}
		turnID, err = u.compact(requestID)
		return err
	})
	if err != nil {
		return "", fmt.Errorf("compact conversation: %w", err)
	}
	return turnID, nil
}

func (u *unit) compact(requestID string) (string, error) {
	if err := u.checkCompactable(); err != nil {
		return "", err
	}
	seq, err := u.repo.NextTurnSeq(u.ctx, u.id())
	if err != nil {
		return "", fmt.Errorf("allocate turn seq: %w", err)
	}
	current, err := u.e.sessionOf(u.ctx, &u.row)
	if err != nil {
		return "", err
	}
	prepared, err := turn.Prepare(u.ctx, &turn.Request{
		Input: contract.TurnInput{Session: current, FirstTurn: seq == 1, Trigger: contract.TriggerSubmit, Compact: true},
		Tools: u.e.runtime.Tooling(),
	}, u.e.turnSources())
	if err != nil {
		return "", fmt.Errorf("prepare compaction turn: %w", err)
	}
	if prepared.Hold {
		return "", contract.ErrCompactionUnavailable
	}
	if err := u.e.runtime.ValidateLaunch(current.Provider, &prepared.Launch); err != nil {
		return "", fmt.Errorf("validate compaction launch: %w", err)
	}
	t, native, err := u.startTurn(seq, requestID)
	if err != nil {
		return "", err
	}
	if _, err := u.emit(t.ID, "", contract.EventTurnStarted, 0, t.Resource()); err != nil {
		return "", err
	}
	u.after = append(u.after, prepared.AfterCommit...)
	id, job := u.id(), &sendJob{turnID: t.ID, nativeID: native.id, text: CompactText, launch: prepared.Launch, compact: true}
	u.later("send compaction", func(ctx context.Context) error { return u.e.send(ctx, id, job) })
	return t.ID, nil
}

// checkCompactable requires a root that is not archived, no running turn, no send-now target and
// an active native session with a native reference.
func (u *unit) checkCompactable() error {
	q, err := u.queueOf()
	if err != nil {
		return err
	}
	if u.host.archived {
		return contract.ErrArchived
	}
	if u.host.running != "" || q.State().PriorityTarget != "" || u.row.ActiveNativeSessionID == "" {
		return contract.ErrCompactionUnavailable
	}
	native, err := u.repo.Native(u.ctx, u.row.ActiveNativeSessionID)
	if err != nil {
		return fmt.Errorf("read active native session: %w", err)
	}
	if native.NativeRef == "" || native.Status == contract.NativeRetired || native.Provider != u.row.Provider {
		return contract.ErrCompactionUnavailable
	}
	return nil
}
