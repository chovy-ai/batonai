package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

const commandTimeout = 10 * time.Second

type sendJob struct {
	turnID           string
	item             agentrun.SessionInput
	reset            agentrun.SettingsPatch
	workspaceStarted bool
}

func (s *Sessions) enqueueSend(ctx context.Context, id string, job *sendJob) {
	s.enqueue(ctx, id, func(ctx context.Context) error {
		if err := s.send(ctx, id, job); err != nil {
			s.logger.WarnContext(ctx, "deliver session turn", "turn_id", job.turnID, "error", err)
			return errors.Join(err, s.finish(ctx, id, job.turnID, agentrun.TurnFailed, agentrun.FailureCode(err)))
		}
		return nil
	})
}

func (s *Sessions) enqueue(ctx context.Context, id string, fn func(context.Context) error) {
	s.enqueueWithParent(trace.Parent(ctx), id, fn)
}

func (s *Sessions) enqueueWithParent(parent, id string, fn func(context.Context) error) {
	s.jobs.Enqueue("session/"+id, func(ctx context.Context) error {
		return fn(trace.WithParent(ctx, parent))
	})
}

func (s *Sessions) send(ctx context.Context, id string, job *sendJob) error {
	row, turn, ok, err := s.runningTurn(ctx, id, job.turnID)
	if err != nil || !ok {
		return err
	}
	err = s.deliver(ctx, &row, &turn, job)
	if !errors.Is(err, agentrun.ErrUnknownSession) {
		return err
	}
	if err := s.clearSession(ctx, id, turn.ID, row.Handle.String); err != nil {
		return err
	}
	row, turn, ok, err = s.runningTurn(ctx, id, job.turnID)
	if err != nil || !ok {
		return err
	}
	return s.deliver(ctx, &row, &turn, job)
}

func (s *Sessions) deliver(ctx context.Context, row *db.Session, turn *db.Turn, job *sendJob) error {
	if turn.InterruptRequestedAt.Valid {
		return s.finish(ctx, row.ID, turn.ID, agentrun.TurnInterrupted, agentrun.ErrTurnInterrupted)
	}
	session, err := s.sessionForTurn(ctx, row, turn.ID, job.item.Launch)
	if err != nil || session == "" {
		return err
	}
	in, err := s.sendInput(ctx, job, row)
	if err != nil {
		return err
	}
	if job.item.ObserveWorkspace && !job.workspaceStarted {
		s.beginWorkspaceObservation(ctx, row.ID, row.Cwd, turn.ID)
		job.workspaceStarted = true
	}
	if err := s.runtime.Send(ctx, session, &in); err != nil {
		return fmt.Errorf("send agent input: %w", err)
	}
	return s.afterSend(ctx, row.ID, turn.ID, session)
}

func (s *Sessions) sessionForTurn(ctx context.Context, row *db.Session, turnID string, launch *agentrun.Launch) (string, error) {
	prefs := settings(row)
	if row.Handle.Valid {
		if err := s.runtime.SetPermissionMode(ctx, row.Handle.String, prefs.PermissionMode); err != nil {
			return "", fmt.Errorf("reconcile agent permission mode: %w", err)
		}
		return row.Handle.String, nil
	}
	id := row.ID
	session, err := s.runtime.Start(ctx, &agentrun.Spec{
		Provider: agentrun.Provider(row.Provider), Cwd: row.Cwd, Home: row.Home.String, Launch: launch,
		NativeRef: row.NativeRef.String, Instructions: row.Instructions.String, Model: prefs.Model, ReasoningEffort: prefs.ReasoningEffort, PermissionMode: prefs.PermissionMode,
	},
		agentrun.SinkFunc(func(ctx context.Context, evt *agentrun.Event) error { return s.onEvent(ctx, id, evt) }))
	if err != nil {
		return "", fmt.Errorf("start agent session: %w", err)
	}
	stored := false
	err = s.change(ctx, id, false, func(tx *change) error {
		if active(&tx.row, turnID) {
			tx.row.Handle, stored = stringValue(session), true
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

func (s *Sessions) clearSession(ctx context.Context, id, turnID, session string) error {
	err := s.change(ctx, id, false, func(tx *change) error {
		if active(&tx.row, turnID) && tx.row.Handle.String == session {
			tx.row.Handle = sql.NullString{}
		}
		return nil
	})
	if isMissing(err) {
		return nil
	}
	return err
}

func (s *Sessions) afterSend(ctx context.Context, id, turnID, session string) error {
	row, turn, ok, err := s.runningTurn(ctx, id, turnID)
	if err != nil {
		return err
	}
	if row.ID == "" {
		return s.closeSession(ctx, session)
	}
	if ok && turn.InterruptRequestedAt.Valid {
		return s.stopTurn(ctx, id, turnID)
	}
	return nil
}

func (s *Sessions) runningTurn(ctx context.Context, id, turnID string) (db.Session, db.Turn, bool, error) {
	var row db.Session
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
	return row, turn, turn.Status == string(agentrun.TurnRunning), nil
}

func (s *Sessions) sendInput(ctx context.Context, job *sendJob, row *db.Session) (agentrun.Input, error) {
	prefs := settings(row)
	in, err := s.input(ctx, &job.item)
	if err != nil {
		return in, err
	}
	in.Model, in.ReasoningEffort, in.ServiceTier = prefs.Model, prefs.ReasoningEffort, prefs.ServiceTier
	if needsDefaults(job.reset, prefs) {
		err := s.restoreDefaults(ctx, &in, agentrun.Provider(row.Provider), job.reset)
		return in, err
	}
	return in, nil
}

func (s *Sessions) input(ctx context.Context, item *agentrun.SessionInput) (agentrun.Input, error) {
	in := agentrun.Input{Text: item.PromptPrefix + item.Text, Compact: item.Compact, Launch: item.Launch, Queued: item.Queued}
	if item.Context != "" {
		if in.Text != "" {
			in.Text += "\n\n"
		}
		in.Text += item.Context
	}
	for _, ref := range item.Files {
		file, err := s.files.Get(ctx, ref.ID)
		if err != nil {
			return in, fmt.Errorf("read agent input file: %w", err)
		}
		in.Attachments = append(in.Attachments, agentrun.Attachment{Path: file.Path, MimeType: file.MimeType, Name: ref.Name})
	}
	for _, path := range item.Paths {
		in.Attachments = append(in.Attachments, agentrun.Attachment{Path: path.Path})
	}
	return in, nil
}

func needsDefaults(reset agentrun.SettingsPatch, prefs agentrun.Settings) bool {
	return (reset.Model != nil && prefs.Model == "") ||
		(reset.ReasoningEffort != nil && prefs.ReasoningEffort == "") ||
		(reset.ServiceTier != nil && prefs.ServiceTier == "")
}

func (s *Sessions) restoreDefaults(ctx context.Context, in *agentrun.Input, provider agentrun.Provider, reset agentrun.SettingsPatch) error {
	models, err := s.runtime.Models(ctx, provider)
	if err != nil {
		return fmt.Errorf("read default agent settings: %w", err)
	}
	var selected *agentrun.Model
	for i := range models {
		model := &models[i]
		if (in.Model == "" && model.Default) || (in.Model != "" && in.Model == model.ID) {
			selected = model
			break
		}
	}
	if selected == nil {
		return fmt.Errorf("find provider default model: %w", agentrun.ErrUnavailable)
	}
	if reset.Model != nil && in.Model == "" {
		in.Model = selected.ID
	}
	if reset.ReasoningEffort != nil && in.ReasoningEffort == "" {
		in.ReasoningEffort = selected.DefaultReasoningEffort
		if provider == agentrun.ProviderClaude && in.ReasoningEffort == "" {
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

func (s *Sessions) finish(ctx context.Context, id, turnID string, status agentrun.TurnStatus, failure *errs.Error) error {
	observed := s.endWorkspaceObservation(ctx, id, turnID)
	err := s.change(ctx, id, true, func(tx *change) error {
		if !active(&tx.row, turnID) {
			return nil
		}
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read turn to finish: %w", err)
		}
		if err := s.recordWorkspaceObservation(tx, &turn, observed); err != nil {
			return err
		}
		return s.completeTurn(tx, &turn, status, failure, false)
	})
	if isMissing(err) {
		return nil
	}
	return err
}
