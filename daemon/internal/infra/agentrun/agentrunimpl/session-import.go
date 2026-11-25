package agentrunimpl

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ListHistory returns native local sessions for explicit import.
func (s *Sessions) ListHistory(ctx context.Context, provider agentrun.Provider, cursor string) (agentrun.NativeHistoryPage, error) {
	if store.InWriteTx(ctx) {
		return agentrun.NativeHistoryPage{}, fmt.Errorf("read provider history: %w", store.ErrInWriteTx)
	}
	page, err := s.runtime.ListHistory(ctx, provider, cursor)
	if err != nil {
		return page, fmt.Errorf("read provider history: %w", err)
	}
	return page, nil
}

// Import copies a provider branch and invokes the owner while the imported transcript is still in its write transaction.
func (s *Sessions) Import(ctx context.Context, input *agentrun.ImportInput, commit func(context.Context, *agentrun.ImportResult) error) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("import native history: %w", store.ErrInWriteTx)
	}
	contents, err := s.runtime.ForkHistory(ctx, input.Provider, input.SourceID)
	if err != nil {
		return fmt.Errorf("copy native history: %w", err)
	}
	if contents.Source.ID != input.SourceID || contents.Source.Provider != input.Provider ||
		contents.Reference == "" || len(contents.Turns) == 0 {
		return fmt.Errorf("native branch has no readable transcript: %w", errs.ErrInvalidArgument)
	}
	if err := verifyImportDirectory(contents.Source.Cwd); err != nil {
		return err
	}
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		result, err := s.importNativeSession(ctx, input.Owner, &contents)
		if err != nil {
			return err
		}
		return commit(ctx, &result)
	})
	if err != nil {
		return fmt.Errorf("save imported native history: %w", err)
	}
	return nil
}

func verifyImportDirectory(path string) error {
	if !filepath.IsAbs(path) {
		return errs.ErrInvalidArgument
	}
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("read the original working directory: %w: %w", errs.ErrInvalidArgument, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("original working directory is unavailable: %w", errs.ErrInvalidArgument)
	}
	return nil
}

func (s *Sessions) importNativeSession(ctx context.Context, owner agentrun.Owner, contents *agentrun.NativeHistory) (agentrun.ImportResult, error) {
	out := agentrun.ImportResult{Source: contents.Source}
	session, err := s.Create(ctx, &agentrun.CreateInput{
		Owner: owner, Provider: contents.Source.Provider, Cwd: contents.Source.Cwd,
		Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault},
	})
	if err != nil {
		return out, err
	}
	err = s.change(ctx, session.ID, false, func(tx *change) error {
		tx.row.NativeRef = stringValue(contents.Reference)
		tx.capture = &out.Session
		now := tx.now
		for i := range contents.Turns {
			source := &contents.Turns[i]
			if err := s.importNativeTurn(tx, source); err != nil {
				return err
			}
			if source.Prompt != "" {
				out.LastPrompt = source.Prompt
			}
			tx.events = tx.events[:0]
		}
		tx.now = now
		return nil
	})
	return out, err
}

func (s *Sessions) importNativeTurn(tx *change, source *agentrun.NativeTurn) error {
	tx.now = source.StartedAt.UnixMilli()
	turn, err := s.startTurn(tx)
	if err != nil {
		return err
	}
	turn.NativeTurnRef = stringValue(source.Ref)
	if source.Prompt != "" {
		if _, err := s.saveMessage(tx, &turn, agentrun.RoleUser, "", &agentrun.SessionInput{Text: source.Prompt}, false); err != nil {
			return err
		}
	}
	if err := tx.event(&turn, "", string(agentrun.EventTurnStarted), false, turnResource(&turn)); err != nil {
		return err
	}
	for i := range source.Items {
		item := &source.Items[i]
		if item.ID == "" {
			id, err := s.id()
			if err != nil {
				return err
			}
			item.ID = id
		}
		if item.Status == agentrun.ItemInProgress {
			item.Status = agentrun.ItemCancelled
		}
		if err := s.recordItem(tx, &turn, agentrun.EventItemCompleted, item); err != nil {
			return err
		}
	}
	return s.completeTurn(tx, &turn, source.Status, nil, false)
}
