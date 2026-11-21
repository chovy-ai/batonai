package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"path/filepath"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// CreateConversation persists a new conversation without starting an agent session.
func (s *Service) CreateConversation(ctx context.Context, in biz.CreateInput) (biz.Conversation, error) {
	if !validDirectory(in.Cwd) || !validProvider(in.Provider) {
		return biz.Conversation{}, errs.ErrInvalidArgument
	}
	prefs, err := mergeSettings(biz.Settings{PermissionMode: agentrun.PermissionModeDefault}, in.Settings)
	if err != nil {
		return biz.Conversation{}, err
	}
	id, err := s.id()
	if err != nil {
		return biz.Conversation{}, err
	}
	var result biz.Conversation
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		now := s.clock.Now().UnixMilli()
		if err := q.InsertConversation(ctx, db.InsertConversationParams{
			ID: id, Provider: string(in.Provider), Cwd: in.Cwd,
			Model: stringValue(prefs.Model), ReasoningEffort: stringValue(prefs.ReasoningEffort),
			ServiceTier: stringValue(prefs.ServiceTier), PermissionMode: string(prefs.PermissionMode),
			CreatedAt: now, UpdatedAt: now,
		}); err != nil {
			return fmt.Errorf("insert conversation: %w", err)
		}
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		tx := &change{ctx: ctx, q: q, row: row, now: now, summary: true}
		if err := s.commit(tx); err != nil {
			return err
		}
		result = summary(&tx.row)
		return nil
	})
	if err != nil {
		return result, fmt.Errorf("create conversation: %w", err)
	}
	return result, nil
}

// UpdateConversation changes title or archive state and publishes the changed fields.
func (s *Service) UpdateConversation(ctx context.Context, id string, patch biz.ConversationPatch) error {
	return s.change(ctx, id, func(tx *change) error {
		if patch.Title != nil && *patch.Title != tx.row.Title {
			tx.row.Title = *patch.Title
			tx.summary = true
		} else {
			patch.Title = nil
		}
		if patch.Archived != nil && flag(*patch.Archived) != tx.row.Archived {
			tx.row.Archived = flag(*patch.Archived)
			tx.summary = true
		} else {
			patch.Archived = nil
		}
		if !tx.summary {
			return nil
		}
		return tx.event(nil, "", biz.EventConversationUpdated, true, patch)
	})
}

// UpdateSettings sends permission changes to a live session before persisting them.
func (s *Service) UpdateSettings(ctx context.Context, id string, patch biz.SettingsPatch) error {
	if err := s.applyPermission(ctx, id, patch); err != nil {
		return err
	}
	return s.change(ctx, id, func(tx *change) error {
		return tx.updateSettings(patch)
	})
}

func (s *Service) applyPermission(ctx context.Context, id string, patch biz.SettingsPatch) error {
	if patch.PermissionMode == nil {
		return nil
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return err
	}
	prefs, err := mergeSettings(settings(&row), patch)
	if err != nil || !row.SessionID.Valid {
		return err
	}
	if err := s.agents.SetPermissionMode(ctx, row.SessionID.String, prefs.PermissionMode); err != nil {
		return fmt.Errorf("apply permission mode: %w: %w", agentrun.FailureCode(err), err)
	}
	return nil
}

func (tx *change) updateSettings(patch biz.SettingsPatch) error {
	old := settings(&tx.row)
	prefs, err := mergeSettings(old, patch)
	if err != nil || prefs == old {
		return err
	}
	tx.row.Model, tx.row.ReasoningEffort, tx.row.ServiceTier = stringValue(prefs.Model), stringValue(prefs.ReasoningEffort), stringValue(prefs.ServiceTier)
	tx.row.PermissionMode = string(prefs.PermissionMode)
	changes := make(map[string]string)
	if old.Model != prefs.Model {
		changes["model"] = prefs.Model
	}
	if old.ReasoningEffort != prefs.ReasoningEffort {
		changes["reasoning_effort"] = prefs.ReasoningEffort
	}
	if old.ServiceTier != prefs.ServiceTier {
		changes["service_tier"] = prefs.ServiceTier
	}
	if old.PermissionMode != prefs.PermissionMode {
		changes["permission_mode"] = string(prefs.PermissionMode)
	}
	return tx.event(nil, "", biz.EventConversationUpdated, true, struct {
		Settings map[string]string `json:"settings"`
	}{changes})
}

func mergeSettings(prefs biz.Settings, patch biz.SettingsPatch) (biz.Settings, error) {
	if patch.Model != nil {
		prefs.Model = *patch.Model
	}
	if patch.ReasoningEffort != nil {
		prefs.ReasoningEffort = *patch.ReasoningEffort
	}
	if patch.ServiceTier != nil {
		prefs.ServiceTier = *patch.ServiceTier
	}
	if patch.PermissionMode != nil {
		prefs.PermissionMode = agentrun.PermissionMode(*patch.PermissionMode)
		if prefs.PermissionMode == "" {
			prefs.PermissionMode = agentrun.PermissionModeDefault
		}
	}
	switch prefs.PermissionMode {
	case agentrun.PermissionModeDefault, agentrun.PermissionModeAuto, agentrun.PermissionModeFullAccess:
		return prefs, nil
	default:
		return biz.Settings{}, agentrun.ErrInvalidPermission
	}
}

// SetDirectory changes the working directory only before the first turn.
func (s *Service) SetDirectory(ctx context.Context, id, cwd string) error {
	if !validDirectory(cwd) {
		return errs.ErrInvalidArgument
	}
	return s.change(ctx, id, func(tx *change) error {
		next, err := tx.q.NextTurnIndex(tx.ctx, id)
		if err != nil {
			return fmt.Errorf("read first turn index: %w", err)
		}
		if next > 1 {
			return biz.ErrDirectoryLocked
		}
		if tx.row.Cwd == cwd {
			return nil
		}
		tx.row.Cwd, tx.summary = cwd, true
		return tx.event(nil, "", biz.EventConversationUpdated, true, struct {
			Cwd string `json:"cwd"`
		}{cwd})
	})
}

// DeleteConversation removes the conversation and releases its agent session after commit.
func (s *Service) DeleteConversation(ctx context.Context, id string) error {
	var session string
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		if err := s.files.Release(ctx, owner(id)); err != nil {
			return fmt.Errorf("release conversation files: %w", err)
		}
		q := s.queries(ctx)
		if err := q.DeleteConversation(ctx, id); err != nil {
			return fmt.Errorf("delete conversation row: %w", err)
		}
		seq, err := q.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("allocate deletion list sequence: %w", err)
		}
		session = row.SessionID.String
		s.store.AfterCommit(ctx, func() {
			s.publish(ctx, biz.TopicConversations, deletedPush{biz.PushDeleted, seq, id})
		})
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete conversation: %w", err)
	}
	if session == "" {
		return nil
	}
	return s.closeSession(ctx, session)
}

func (s *Service) closeSession(ctx context.Context, session string) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	if err := s.agents.Close(ctx, session); err != nil && !errors.Is(err, agentrun.ErrUnknownSession) {
		return fmt.Errorf("close conversation session: %w: %w", agentrun.FailureCode(err), err)
	}
	return nil
}

func validProvider(provider agentrun.Provider) bool {
	switch provider {
	case agentrun.ProviderClaude, agentrun.ProviderCodex, agentrun.ProviderScripted:
		return true
	default:
		return false
	}
}

func validDirectory(cwd string) bool { return cwd == "" || filepath.IsAbs(cwd) }

func owner(id string) filestore.Owner { return filestore.Owner{Kind: "agentconversation", ID: id} }

func active(row *db.Conversation, id string) bool { return row.ActiveTurnID == stringValue(id) }

func isMissing(err error) bool {
	return errors.Is(err, biz.ErrNotFound) || errors.Is(err, sql.ErrNoRows)
}
