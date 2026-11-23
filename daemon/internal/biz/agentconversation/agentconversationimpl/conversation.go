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
func (s *Service) CreateConversation(ctx context.Context, request *biz.CreateInput) (biz.Conversation, error) {
	in := *request
	if !validDirectory(in.Cwd) || !validProvider(in.Provider) {
		return biz.Conversation{}, errs.ErrInvalidArgument
	}
	if in.Cwd == "" {
		folder, err := s.defaultFolderProject()
		if err != nil {
			return biz.Conversation{}, err
		}
		in.Cwd = folder.Path
	}
	prefs, err := mergeSettings(biz.Settings{PermissionMode: agentrun.PermissionModeDefault}, in.Settings)
	if err != nil {
		return biz.Conversation{}, fmt.Errorf("validate conversation settings: %w", err)
	}
	receipt, err := newRequestReceipt(in.RequestID, struct {
		Provider biz.Provider
		Cwd      string
		Settings biz.Settings
	}{in.Provider, in.Cwd, prefs})
	if err != nil {
		return biz.Conversation{}, err
	}
	var result biz.Conversation
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		if receipt.id.Valid {
			var found bool
			var readErr error
			result, found, readErr = s.createdConversation(ctx, q, receipt)
			if readErr != nil || found {
				return readErr
			}
		}
		var createErr error
		result, createErr = s.createStoredConversation(ctx, q, &in, prefs, receipt, nil)
		return createErr
	})
	if err != nil {
		return result, fmt.Errorf("create conversation: %w", err)
	}
	return result, nil
}

func (s *Service) createStoredConversation(ctx context.Context, q *db.Queries, in *biz.CreateInput, prefs biz.Settings, receipt requestReceipt, side *sideCreation) (biz.Conversation, error) {
	id, err := s.id()
	if err != nil {
		return biz.Conversation{}, err
	}
	now := s.clock.Now().UnixMilli()
	session, err := s.agents.Create(ctx, &agentrun.CreateInput{
		Owner: agentrun.Owner{Kind: ownerKind, ID: id}, Provider: in.Provider, Cwd: in.Cwd, Settings: prefs,
	})
	if err != nil {
		return biz.Conversation{}, fmt.Errorf("create conversation session: %w", err)
	}
	if err := insertConversation(ctx, q, id, session.ID, now, side); err != nil {
		return biz.Conversation{}, fmt.Errorf("insert conversation: %w", err)
	}
	if err := recordConversationCreation(ctx, q, id, receipt); err != nil {
		return biz.Conversation{}, err
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.Conversation{}, err
	}
	tx := &change{ctx: ctx, q: q, row: row, agents: s.agents, now: now, summary: true}
	if err := s.commit(ctx, tx); err != nil {
		return biz.Conversation{}, err
	}
	return summary(&tx.row, &session), nil
}

func insertConversation(ctx context.Context, q *db.Queries, id, sessionID string, now int64, side *sideCreation) error {
	if side == nil {
		if err := q.InsertConversation(ctx, db.InsertConversationParams{ID: id, SessionID: sessionID, CreatedAt: now, UpdatedAt: now}); err != nil {
			return fmt.Errorf("persist conversation: %w", err)
		}
		return nil
	}
	if err := q.InsertSideConversation(ctx, db.InsertSideConversationParams{
		ID: id, SessionID: sessionID, Title: side.title, CreatedAt: now, UpdatedAt: now,
		SideSourceID: stringValue(side.source.SourceID), SideSourceTurnID: stringValue(side.source.SourceTurnID),
		SideQuote: stringValue(side.source.Quote), SideContext: stringValue(side.history),
	}); err != nil {
		return fmt.Errorf("persist conversation side reference: %w", err)
	}
	return nil
}

func (s *Service) createdConversation(ctx context.Context, q *db.Queries, receipt requestReceipt) (biz.Conversation, bool, error) {
	record, err := q.ConversationCreation(ctx, receipt.id.String)
	if errors.Is(err, sql.ErrNoRows) {
		return biz.Conversation{}, false, nil
	}
	if err != nil {
		return biz.Conversation{}, false, fmt.Errorf("read creation receipt: %w", err)
	}
	if err := receipt.verify(stringValue(record.RequestFingerprint)); err != nil {
		return biz.Conversation{}, false, err
	}
	item, err := s.readConversationSummary(ctx, record.ConversationID)
	return item, err == nil, err
}

func (s *Service) readConversationSummary(ctx context.Context, id string) (biz.Conversation, error) {
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.Conversation{}, err
	}
	session, err := s.agents.Get(ctx, row.SessionID)
	if err != nil {
		return biz.Conversation{}, fmt.Errorf("read conversation summary session: %w", err)
	}
	return summary(&row, &session), nil
}

func recordConversationCreation(ctx context.Context, q *db.Queries, id string, receipt requestReceipt) error {
	if !receipt.id.Valid {
		return nil
	}
	if err := q.RecordConversationCreation(ctx, db.RecordConversationCreationParams{
		ClientRequestID: receipt.id.String, ConversationID: id, RequestFingerprint: receipt.fingerprint.String,
	}); err != nil {
		return fmt.Errorf("record conversation creation receipt: %w", err)
	}
	return nil
}

// UpdateConversation changes list metadata and publishes the changed fields.
func (s *Service) UpdateConversation(ctx context.Context, id string, patch biz.ConversationPatch) error {
	return s.change(ctx, id, func(tx *change) error {
		if patch.Title != nil {
			tx.row.TitleState = titleManual
		}
		if patch.Title != nil && *patch.Title != tx.row.Title {
			tx.row.Title = *patch.Title
			tx.summary = true
		} else {
			patch.Title = nil
		}
		if patch.Archived != nil && tx.row.ParentConversationID.Valid {
			return biz.ErrDelegationDeleteNotAllowed
		}
		if patch.Archived != nil && flag(*patch.Archived) != tx.row.Archived {
			tx.row.Archived = flag(*patch.Archived)
			tx.summary = true
		} else {
			patch.Archived = nil
		}
		if patch.Pinned != nil && flag(*patch.Pinned) != tx.row.Pinned {
			tx.row.Pinned = flag(*patch.Pinned)
			tx.summary = true
		} else {
			patch.Pinned = nil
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

// DeleteConversation removes the conversation and its delegated children and releases their
// agent sessions after commit. A child is deleted only with its parent.
func (s *Service) DeleteConversation(ctx context.Context, id string) error {
	var closeProvider agentrun.Followup
	var closeChildren []agentrun.Followup
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		if row.ParentConversationID.Valid {
			return biz.ErrDelegationDeleteNotAllowed
		}
		closeChildren, err = s.deleteChildren(ctx, s.queries(ctx), id)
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
		closeChildren = append(closeChildren, closeProvider)
	}
	return runFollowups(ctx, closeChildren)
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
