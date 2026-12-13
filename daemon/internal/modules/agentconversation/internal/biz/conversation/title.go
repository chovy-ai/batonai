package conversation

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

// titleCandidate is what the title job reads before calling the provider.
type titleCandidate struct {
	provider contract.Provider
	model    string
	text     string
}

// scheduleTitle queues title generation on the job key "title" (§4.10).
func (e *Engine) scheduleTitle(ctx context.Context, sessionID string) {
	parent := trace.Parent(ctx)
	e.jobs.Enqueue(jobTitle, func(ctx context.Context) error {
		return e.GenerateTitle(trace.WithParent(ctx, parent), sessionID)
	})
}

// GenerateTitle replaces an eligible session's initial title with a provider-generated one: the
// session exists, its title is initial, it is not archived, no turn runs and its queue is empty
// or paused. The provider reads the first non-steered message. An empty result or a provider
// error marks the title failed and keeps the initial title (the error is logged); a generated
// title emits conversation.updated without touching last_turn_sent_at.
func (e *Engine) GenerateTitle(ctx context.Context, sessionID string) error {
	candidate, ok, err := e.titleCandidate(ctx, sessionID)
	if err != nil || !ok {
		return wrapNonNil("check title eligibility", err)
	}
	title, err := e.runtime.GenerateTitle(ctx, candidate.provider, candidate.model, candidate.text)
	if ctx.Err() != nil {
		return fmt.Errorf("generate session title: %w", ctx.Err())
	}
	if err != nil {
		e.logger.WarnContext(ctx, "generate session title", "session_id", sessionID, "provider", candidate.provider, "error", err)
		title = ""
	}
	err = e.change(ctx, sessionID, func(u *unit) error {
		if u.row.TitleState != contract.TitleInitial || u.row.Archived {
			return nil
		}
		state, next := session.GeneratedTitle(u.row.Title, title)
		u.row.TitleState = state
		if state != contract.TitleGenerated {
			return nil
		}
		u.row.Title = next
		_, err := u.emit("", "", contract.EventConversationUpdated, 0, contract.ConversationPatch{Title: &next})
		return err
	})
	if errors.Is(err, contract.ErrNotFound) {
		return nil
	}
	return wrapNonNil("save generated title", err)
}

func (e *Engine) titleCandidate(ctx context.Context, sessionID string) (titleCandidate, bool, error) {
	var out titleCandidate
	ok := false
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, found, err := e.repo.Session(ctx, sessionID)
		if err != nil || !found || !row.Main() {
			return wrapNonNil("read session", err)
		}
		activity, err := e.repo.Activity(ctx, sessionID)
		if err != nil {
			return fmt.Errorf("count session activity: %w", err)
		}
		state, err := e.repo.Queue(ctx, sessionID)
		if err != nil {
			return fmt.Errorf("read session queue: %w", err)
		}
		if !session.TitleEligible(session.TitleCheck{
			TitleState: row.TitleState, Archived: row.Archived, Running: activity.RunningTurnID != "",
			Queued: int(activity.QueueCount + activity.HiddenCount), Paused: state.Paused,
		}) {
			return nil
		}
		text, found, err := e.repo.FirstUserMessage(ctx, sessionID)
		if err != nil || !found {
			return wrapNonNil("read first user message", err)
		}
		out, ok = titleCandidate{provider: row.Provider, model: row.Settings.Model, text: text}, true
		return nil
	})
	return out, ok, wrapNonNil("read title candidate", err)
}
