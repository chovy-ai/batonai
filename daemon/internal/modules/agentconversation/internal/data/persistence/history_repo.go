package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/branch"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/importer"
)

// HistoryRepo persists compaction receipts and native history import records.
type HistoryRepo struct {
	store store.Store
}

var (
	_ branch.CompactionRepo = (*HistoryRepo)(nil)
	_ importer.Repo         = (*HistoryRepo)(nil)
)

// NewHistoryRepo constructs a HistoryRepo backed by storage.
func NewHistoryRepo(storage store.Store) *HistoryRepo {
	return &HistoryRepo{store: storage}
}

// FindCompaction returns the turn ID recorded for a prior compaction request, if any.
func (r *HistoryRepo) FindCompaction(ctx context.Context, conversationID, clientRequestID string) (string, bool, error) {
	turnID, err := r.q(ctx).FindCompaction(ctx, FindCompactionParams{
		ConversationID: conversationID, ClientRequestID: clientRequestID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("find compaction receipt: %w", err)
	}
	return turnID, true, nil
}

// RecordCompaction saves an idempotency receipt for a newly started compaction turn.
func (r *HistoryRepo) RecordCompaction(ctx context.Context, conversationID, clientRequestID, turnID string) error {
	if err := r.q(ctx).RecordCompaction(ctx, RecordCompactionParams{
		ConversationID: conversationID, ClientRequestID: clientRequestID, TurnID: turnID,
	}); err != nil {
		return fmt.Errorf("record compaction receipt: %w", err)
	}
	return nil
}

// ImportedConversation returns the conversation ID already imported for (provider, sourceNativeID).
func (r *HistoryRepo) ImportedConversation(ctx context.Context, provider contract.Provider, sourceNativeID string) (string, bool, error) {
	id, err := r.q(ctx).ImportedConversation(ctx, ImportedConversationParams{
		Provider: string(provider), SourceNativeID: sourceNativeID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("read imported conversation: %w", err)
	}
	return id, true, nil
}

// RecordImport stores the mapping between a native provider session and its imported conversation.
func (r *HistoryRepo) RecordImport(ctx context.Context, provider contract.Provider, sourceNativeID, conversationID string) error {
	if err := r.q(ctx).RecordImport(ctx, RecordImportParams{
		Provider: string(provider), SourceNativeID: sourceNativeID, ConversationID: conversationID,
	}); err != nil {
		return fmt.Errorf("record native import: %w", err)
	}
	return nil
}

// FolderProjectExists reports whether a saved folder project exists for id.
func (r *HistoryRepo) FolderProjectExists(ctx context.Context, id string) (bool, error) {
	_, err := r.q(ctx).FolderProjectByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("check folder project: %w", err)
	}
	return true, nil
}

func (r *HistoryRepo) q(ctx context.Context) *Queries { return New(r.store.DB(ctx)) }
