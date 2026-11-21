package agentconversationimpl

import (
	"context"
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
		return biz.Conversation{}, fmt.Errorf("validate conversation settings: %w", err)
	}
	id, err := s.id()
	if err != nil {
		return biz.Conversation{}, err
	}
	var result biz.Conversation
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		now := s.clock.Now().UnixMilli()
		session, err := s.agents.Create(ctx, &agentrun.CreateInput{
			Owner: agentrun.Owner{Kind: ownerKind, ID: id}, Provider: in.Provider, Cwd: in.Cwd, Settings: prefs,
		})
		if err != nil {
			return fmt.Errorf("create conversation session: %w", err)
		}
		if err := q.InsertConversation(ctx, db.InsertConversationParams{ID: id, SessionID: session.ID, CreatedAt: now, UpdatedAt: now}); err != nil {
			return fmt.Errorf("insert conversation: %w", err)
		}
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		tx := &change{ctx: ctx, q: q, row: row, agents: s.agents, now: now, summary: true}
		if err := s.commit(ctx, tx); err != nil {
			return err
		}
		result = summary(&tx.row, &session)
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
		return tx.event(biz.EventConversationUpdated, patch)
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
	session, err := s.agents.Get(ctx, row.SessionID)
	if err != nil {
		return fmt.Errorf("read session settings: %w", err)
	}
	prefs, err := mergeSettings(session.Settings, patch)
	if err != nil {
		return fmt.Errorf("validate session settings: %w", err)
	}
	if err := s.agents.ApplyPermission(ctx, row.SessionID, prefs.PermissionMode); err != nil {
		return fmt.Errorf("apply conversation permission: %w", err)
	}
	return nil
}

func (tx *change) updateSettings(patch biz.SettingsPatch) error {
	_, changed, err := tx.agents.UpdateSettings(tx.ctx, tx.row.SessionID, patch)
	if err != nil {
		return fmt.Errorf("update session settings: %w", err)
	}
	if changed == (biz.SettingsPatch{}) {
		return nil
	}
	changes := make(map[string]string)
	for name, value := range map[string]*string{
		"model": changed.Model, "reasoning_effort": changed.ReasoningEffort,
		"service_tier": changed.ServiceTier, "permission_mode": changed.PermissionMode,
	} {
		if value != nil {
			changes[name] = *value
		}
	}
	return tx.event(biz.EventConversationUpdated, struct {
		Settings map[string]string `json:"settings"`
	}{changes})
}

func mergeSettings(prefs biz.Settings, patch biz.SettingsPatch) (biz.Settings, error) {
	updated, valid := prefs.WithPatch(patch)
	if !valid {
		return biz.Settings{}, agentrun.ErrInvalidPermission
	}
	return updated, nil
}

// SetDirectory changes the working directory only before the first turn.
func (s *Service) SetDirectory(ctx context.Context, id, cwd string) error {
	if !validDirectory(cwd) {
		return errs.ErrInvalidArgument
	}
	return s.change(ctx, id, func(tx *change) error {
		changed, err := s.agents.SetCwd(tx.ctx, tx.row.SessionID, cwd)
		if errors.Is(err, agentrun.ErrStarted) {
			return biz.ErrDirectoryLocked
		}
		if err != nil {
			return fmt.Errorf("set session directory: %w", err)
		}
		if !changed {
			return nil
		}
		tx.summary = true
		return tx.event(biz.EventConversationUpdated, struct {
			Cwd string `json:"cwd"`
		}{cwd})
	})
}

// DeleteConversation removes the conversation and releases its agent session after commit.
func (s *Service) DeleteConversation(ctx context.Context, id string) error {
	var closeProvider agentrun.Followup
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
		closeProvider, err = s.agents.Delete(ctx, row.SessionID)
		if err != nil {
			return fmt.Errorf("delete conversation session: %w", err)
		}
		s.store.AfterCommit(ctx, func() {
			s.publish(ctx, biz.TopicConversations, deletedPush{biz.PushDeleted, seq, id})
		})
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete conversation: %w", err)
	}
	if closeProvider != nil {
		return closeProvider(ctx)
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

func owner(id string) filestore.Owner { return filestore.Owner{Kind: ownerKind, ID: id} }
