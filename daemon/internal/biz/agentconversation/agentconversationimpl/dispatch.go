package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

const commandTimeout = 10 * time.Second

type sendJob struct {
	turnID string
	item   biz.SubmitItem
	reset  biz.SettingsPatch
}

func (s *Service) enqueueSend(ctx context.Context, id string, job *sendJob) {
	s.enqueue(ctx, id, func(ctx context.Context) error {
		if err := s.send(ctx, id, job); err != nil {
			s.logger.WarnContext(ctx, "deliver conversation turn", "turn_id", job.turnID, "error", err)
			coded := agent.FailureCode(err)
			if errors.Is(err, agent.ErrTurnLimit) {
				coded = biz.ErrTurnLimit
			}
			return errors.Join(err, s.finish(ctx, id, job.turnID, agent.TurnFailed, coded))
		}
		return nil
	})
}

func (s *Service) enqueue(ctx context.Context, id string, fn func(context.Context) error) {
	parent := trace.Parent(ctx)
	s.jobs.Enqueue(topic(id), func(ctx context.Context) error {
		return fn(trace.WithParent(ctx, parent))
	})
}

func (s *Service) send(ctx context.Context, id string, job *sendJob) error {
	row, turn, ok, err := s.runningTurn(ctx, id, job.turnID)
	if err != nil || !ok {
		return err
	}
	err = s.deliver(ctx, &row, &turn, job)
	if !errors.Is(err, agent.ErrUnknownSession) {
		return err
	}
	if err := s.clearSession(ctx, id, turn.ID, row.SessionID.String); err != nil {
		return err
	}
	row, turn, ok, err = s.runningTurn(ctx, id, job.turnID)
	if err != nil || !ok {
		return err
	}
	return s.deliver(ctx, &row, &turn, job)
}

func (s *Service) deliver(ctx context.Context, row *db.Conversation, turn *db.Turn, job *sendJob) error {
	if turn.InterruptRequestedAt.Valid {
		return s.finish(ctx, row.ID, turn.ID, agent.TurnInterrupted, biz.ErrTurnInterrupted)
	}
	session, err := s.sessionForTurn(ctx, row, turn.ID)
	if err != nil || session == "" {
		return err
	}
	in, err := s.sendInput(ctx, job, row)
	if err != nil {
		return err
	}
	if err := s.agents.Send(ctx, session, &in); err != nil {
		return fmt.Errorf("send agent input: %w", err)
	}
	return s.afterSend(ctx, row.ID, turn.ID, session)
}

func (s *Service) sessionForTurn(ctx context.Context, row *db.Conversation, turnID string) (string, error) {
	prefs := settings(row)
	if row.SessionID.Valid {
		if err := s.agents.SetPermissionMode(ctx, row.SessionID.String, prefs.PermissionMode); err != nil {
			return "", fmt.Errorf("reconcile agent permission mode: %w", err)
		}
		return row.SessionID.String, nil
	}
	id := row.ID
	session, err := s.agents.Start(ctx, &agent.Spec{
		Provider: agent.Provider(row.Provider), Cwd: row.Cwd,
		NativeRef: row.NativeRef.String, Model: prefs.Model, ReasoningEffort: prefs.ReasoningEffort, PermissionMode: prefs.PermissionMode,
	},
		agent.SinkFunc(func(ctx context.Context, evt *agent.Event) error { return s.onEvent(ctx, id, evt) }))
	if err != nil {
		return "", fmt.Errorf("start agent session: %w", err)
	}
	stored := false
	err = s.change(ctx, id, func(tx *change) error {
		if active(&tx.row, turnID) {
			tx.row.SessionID, stored = stringValue(session), true
		}
		return nil
	})
	if isMissing(err) {
		err = nil
	}
	if err != nil || !stored {
		return "", errors.Join(err, s.closeSession(ctx, session))
	}
	return session, nil
}

func (s *Service) clearSession(ctx context.Context, id, turnID, session string) error {
	err := s.change(ctx, id, func(tx *change) error {
		if active(&tx.row, turnID) && tx.row.SessionID.String == session {
			tx.row.SessionID = sql.NullString{}
		}
		return nil
	})
	if isMissing(err) {
		return nil
	}
	return err
}

func (s *Service) afterSend(ctx context.Context, id, turnID, session string) error {
	row, turn, ok, err := s.runningTurn(ctx, id, turnID)
	if err != nil {
		return err
	}
	if row.ID == "" {
		return s.closeSession(ctx, session)
	}
	if ok && turn.InterruptRequestedAt.Valid {
		return s.stopTurn(ctx, id, turnID, session)
	}
	return nil
}

func (s *Service) runningTurn(ctx context.Context, id, turnID string) (db.Conversation, db.Turn, bool, error) {
	var row db.Conversation
	var turn db.Turn
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		row, err = s.read(ctx, id)
		if isMissing(err) {
			return nil
		}
		if err != nil || !active(&row, turnID) {
			return err
		}
		turn, err = s.queries(ctx).GetTurn(ctx, turnID)
		if err != nil {
			return fmt.Errorf("read running turn: %w", err)
		}
		return nil
	})
	if err != nil {
		return row, turn, false, fmt.Errorf("read active turn snapshot: %w", err)
	}
	return row, turn, turn.Status == string(agent.TurnRunning), nil
}

func (s *Service) sendInput(ctx context.Context, job *sendJob, row *db.Conversation) (agent.Input, error) {
	prefs := settings(row)
	in, err := s.input(ctx, &job.item)
	if err != nil {
		return in, err
	}
	in.Model, in.ReasoningEffort, in.ServiceTier = prefs.Model, prefs.ReasoningEffort, prefs.ServiceTier
	if needsDefaults(job.reset, prefs) {
		err := s.restoreDefaults(ctx, &in, agent.Provider(row.Provider), job.reset)
		return in, err
	}
	return in, nil
}

func (s *Service) input(ctx context.Context, item *biz.SubmitItem) (agent.Input, error) {
	in := agent.Input{Text: item.Text}
	for _, ref := range item.Files {
		file, err := s.files.Get(ctx, ref.ID)
		if err != nil {
			return in, fmt.Errorf("read agent input file: %w", err)
		}
		in.Attachments = append(in.Attachments, agent.Attachment{Path: file.Path, MimeType: file.MimeType, Name: ref.Name})
	}
	for _, path := range item.Paths {
		in.Attachments = append(in.Attachments, agent.Attachment{Path: path.Path})
	}
	return in, nil
}

func needsDefaults(reset biz.SettingsPatch, prefs biz.Settings) bool {
	return (reset.Model != nil && prefs.Model == "") ||
		(reset.ReasoningEffort != nil && prefs.ReasoningEffort == "") ||
		(reset.ServiceTier != nil && prefs.ServiceTier == "")
}

func (s *Service) restoreDefaults(ctx context.Context, in *agent.Input, provider agent.Provider, reset biz.SettingsPatch) error {
	models, err := s.agents.Models(ctx, provider)
	if err != nil {
		return fmt.Errorf("read default agent settings: %w", err)
	}
	var selected *agent.Model
	for i := range models {
		model := &models[i]
		if (in.Model == "" && model.Default) || (in.Model != "" && in.Model == model.ID) {
			selected = model
			break
		}
	}
	if selected == nil {
		return fmt.Errorf("find provider default model: %w", agent.ErrUnavailable)
	}
	if reset.Model != nil && in.Model == "" {
		in.Model = selected.ID
	}
	if reset.ReasoningEffort != nil && in.ReasoningEffort == "" {
		in.ReasoningEffort = selected.DefaultReasoningEffort
		if provider == agent.ProviderClaude && in.ReasoningEffort == "" {
			in.ReasoningEffort = "default"
		}
	}
	if reset.ServiceTier != nil && in.ServiceTier == "" {
		in.ServiceTier = selected.DefaultServiceTier
		if in.ServiceTier == "" {
			in.ServiceTier = "default"
		}
	}
	return nil
}

func (s *Service) finish(ctx context.Context, id, turnID string, status agent.TurnStatus, failure *errs.Error) error {
	err := s.change(ctx, id, func(tx *change) error {
		if !active(&tx.row, turnID) {
			return nil
		}
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read turn to finish: %w", err)
		}
		return s.completeTurn(tx, &turn, status, failure, false)
	})
	if isMissing(err) {
		return nil
	}
	return err
}
