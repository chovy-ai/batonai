package agentconversationimpl

import (
	"context"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

func listProviderPermissions(ctx context.Context, q *db.Queries) ([]biz.ProviderPermission, error) {
	rows, err := q.ListProviderPermissions(ctx)
	if err != nil {
		return nil, fmt.Errorf("read provider permission preferences: %w", err)
	}
	out := make([]biz.ProviderPermission, 0, len(rows))
	for _, row := range rows {
		out = append(out, biz.ProviderPermission{
			Provider: agentrun.Provider(row.Provider), Mode: agentrun.PermissionMode(row.PermissionMode),
		})
	}
	return out, nil
}

// SaveProviderPermission changes one provider default and optionally an idle conversation together.
// Dispatch applies the committed mode to the live runtime before opening its next turn.
func (s *Service) SaveProviderPermission(ctx context.Context, id string, preference biz.ProviderPermission) error {
	if preference.Provider != agentrun.ProviderClaude && preference.Provider != agentrun.ProviderCodex {
		return errs.ErrInvalidArgument
	}
	mode := string(preference.Mode)
	patch := biz.SettingsPatch{PermissionMode: &mode}
	if _, err := mergeSettings(biz.Settings{}, patch); err != nil {
		return err
	}
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		if id != "" {
			if err := s.change(ctx, id, func(tx *change) error {
				return applyStoredPermission(tx, preference.Provider, patch)
			}); err != nil {
				return err
			}
		}
		if err := s.queries(ctx).SaveProviderPermission(ctx, db.SaveProviderPermissionParams{
			Provider: string(preference.Provider), PermissionMode: mode,
		}); err != nil {
			return fmt.Errorf("save provider permission: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("save conversation permission preference: %w", err)
	}
	return nil
}

func applyStoredPermission(tx *change, provider biz.Provider, patch biz.SettingsPatch) error {
	if tx.row.Archived != 0 {
		return biz.ErrArchived
	}
	session, err := tx.agents.Get(tx.ctx, tx.row.SessionID)
	if err != nil {
		return fmt.Errorf("read conversation permission state: %w", err)
	}
	if session.Provider != provider || session.ActiveTurnID != "" || tx.row.QueuePriorityTarget.Valid {
		return errs.ErrInvalidArgument
	}
	return tx.updateSettings(patch)
}
