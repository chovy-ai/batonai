// Package sessioncontextimpl adapts durable sessions to model-facing reads and writes.
package sessioncontextimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

// ProviderSet assembles the session context adapter.
var ProviderSet = wire.NewSet(New, wire.Bind(new(sessioncontext.Service), new(*Service)))

// Service reads and writes sessions through their durable runtime contract.
type Service struct {
	sessions agentrun.Service
	store    store.Store
	logger   *slog.Logger
}

var _ sessioncontext.Service = (*Service)(nil)

// New constructs the stateless adapter without IO.
func New(sessions agentrun.Service, storage store.Store, logger *slog.Logger) *Service {
	return &Service{sessions: sessions, store: storage, logger: logger.With("module", "sessioncontext")}
}

func encodeInput(input *sessioncontext.SendInput) (json.RawMessage, error) {
	if input == nil || (input.Kind != "" && input.Kind != string(agentrun.SessionDelegation)) {
		return nil, agentrun.ErrInvalid
	}
	item, err := json.Marshal(struct {
		Text           string             `json:"text"`
		Files          []agentrun.FileRef `json:"files"`
		Paths          []agentrun.PathRef `json:"paths"`
		Kind           string             `json:"kind,omitempty"`
		PermissionMode string             `json:"permission_mode,omitempty"`
	}{input.Text, input.Files, input.Paths, input.Kind, input.PermissionMode})
	if err != nil {
		return nil, fmt.Errorf("encode session input: %w", err)
	}
	return item, nil
}

// Send atomically saves input and registers provider delivery on the outer transaction.
func (s *Service) Send(ctx context.Context, id string, input *sessioncontext.SendInput) (sessioncontext.SendResult, error) {
	var out sessioncontext.SendResult
	item, err := encodeInput(input)
	if err != nil {
		return out, err
	}
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		result, err := s.sessions.Submit(ctx, id, &agentrun.SubmitInput{Item: item, Context: input.Context, HoldReason: input.HoldReason, NotifyOwner: true})
		if err != nil {
			return fmt.Errorf("submit session input: %w", err)
		}
		out.SubmissionID = result.Submission.ID
		if result.Turn != nil {
			out.TurnID = result.Turn.ID
		}
		if result.Followup != nil {
			s.store.AfterCommit(ctx, func() {
				post := context.WithoutCancel(store.WithoutTx(ctx))
				if err := result.Followup(post); err != nil {
					s.logger.ErrorContext(post, "deliver submitted session input", "session_id", id, "error", err)
				}
			})
		}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("write session context input: %w", err)
	}
	return out, nil
}

// Amend replaces queued system input only.
func (s *Service) Amend(ctx context.Context, id, submissionID string, input *sessioncontext.SendInput) (bool, error) {
	item, err := encodeInput(input)
	if err != nil {
		return false, err
	}
	amended, err := s.sessions.AmendSubmission(ctx, id, submissionID, item, input.Context)
	if err != nil {
		return false, fmt.Errorf("amend session input: %w", err)
	}
	return amended, nil
}

// Withdraw retracts queued system input only.
func (s *Service) Withdraw(ctx context.Context, id, submissionID string) (bool, error) {
	withdrawn, err := s.sessions.WithdrawSubmission(ctx, id, submissionID)
	if err != nil {
		return false, fmt.Errorf("withdraw session input: %w", err)
	}
	return withdrawn, nil
}
