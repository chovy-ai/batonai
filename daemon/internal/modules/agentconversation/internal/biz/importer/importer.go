// Package importer implements provider-native conversation history discovery and idempotent import.
package importer

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
)

// HistoryPage is one page of provider-native history candidates returned by the runtime.
type HistoryPage struct {
	Candidates []contract.ImportCandidate
	NextCursor string
}

// ImportResult carries the imported session metadata inside the import transaction callback.
type ImportResult struct {
	Session    conversation.RuntimeSession
	Provider   contract.Provider
	SourceID   string
	Title      string
	LastPrompt string
	CreatedAt  time.Time
}

// Repo persists native import receipts and validates project ownership.
type Repo interface {
	ImportedConversation(ctx context.Context, provider contract.Provider, sourceNativeID string) (string, bool, error)
	RecordImport(ctx context.Context, provider contract.Provider, sourceNativeID, conversationID string) error
	FolderProjectExists(ctx context.Context, id string) (bool, error)
}

// Runtime lists and imports provider-native sessions.
type Runtime interface {
	ListHistory(ctx context.Context, provider contract.Provider, cursor string) (HistoryPage, error)
	Import(ctx context.Context, conversationID string, provider contract.Provider, sourceID string, save func(context.Context, *ImportResult) error) error
}

// HistoryImporter discovers and imports provider-native sessions with single-flight protection.
type HistoryImporter struct {
	conv     *conversation.Manager
	convRepo conversation.Repo
	repo     Repo
	runtime  Runtime
	clock    clock.Clock
	logger   *slog.Logger
	imports  sync.Mutex
}

var _ contract.ImporterService = (*HistoryImporter)(nil)

// New constructs a HistoryImporter.
func New(conv *conversation.Manager, convRepo conversation.Repo, repo Repo, runtime Runtime, clk clock.Clock, logger *slog.Logger) *HistoryImporter {
	return &HistoryImporter{
		conv: conv, convRepo: convRepo, repo: repo, runtime: runtime, clock: clk,
		logger: logger.With("module", "agentconversation"),
	}
}

// ListNativeHistory reads provider metadata and marks already-imported sources.
func (h *HistoryImporter) ListNativeHistory(ctx context.Context, provider contract.Provider, cursor string) (contract.ImportPage, error) {
	if !importProvider(provider) || len(cursor) > 4096 {
		return contract.ImportPage{}, errs.ErrInvalidArgument
	}
	page, err := h.runtime.ListHistory(ctx, provider, cursor)
	if err != nil {
		return contract.ImportPage{}, fmt.Errorf("list import candidates: %w", err)
	}
	var out contract.ImportPage
	out.NextCursor = page.NextCursor
	for i := range page.Candidates {
		entry := page.Candidates[i]
		imported, err := h.imported(ctx, provider, entry.ID)
		if err != nil {
			return contract.ImportPage{}, err
		}
		entry.ImportedID = imported
		out.Candidates = append(out.Candidates, entry)
	}
	return out, nil
}

// ImportNativeHistory branches and records each requested source, returning per-row outcomes.
func (h *HistoryImporter) ImportNativeHistory(ctx context.Context, input *contract.ImportBatch) ([]contract.ImportOutcome, error) {
	if err := h.validateImport(ctx, input); err != nil {
		return nil, err
	}
	if !h.imports.TryLock() {
		return nil, contract.ErrImportRunning
	}
	defer h.imports.Unlock()
	seen := make(map[string]bool)
	outcomes := make([]contract.ImportOutcome, 0, len(input.SourceIDs))
	for _, sourceID := range input.SourceIDs {
		if seen[sourceID] {
			continue
		}
		seen[sourceID] = true
		if err := ctx.Err(); err != nil {
			return outcomes, fmt.Errorf("stop importing native history: %w", err)
		}
		outcomes = append(outcomes, h.importOne(ctx, input.Provider, sourceID, input.ProjectID))
	}
	return outcomes, nil
}

func (h *HistoryImporter) validateImport(ctx context.Context, input *contract.ImportBatch) error {
	if !importProvider(input.Provider) || len(input.SourceIDs) == 0 || len(input.SourceIDs) > 100 {
		return errs.ErrInvalidArgument
	}
	for _, id := range input.SourceIDs {
		if !isValidNativeHistoryID(id) {
			return errs.ErrInvalidArgument
		}
	}
	if input.ProjectID == "" || input.ProjectID == "unassigned" {
		return nil
	}
	exists, err := h.repo.FolderProjectExists(ctx, input.ProjectID)
	if err != nil {
		return fmt.Errorf("read import project: %w", err)
	}
	if !exists {
		return fmt.Errorf("import project is unavailable: %w", errs.ErrInvalidArgument)
	}
	return nil
}

func (h *HistoryImporter) importOne(ctx context.Context, provider contract.Provider, sourceID, projectID string) contract.ImportOutcome {
	out := contract.ImportOutcome{SourceID: sourceID}
	existing, err := h.imported(ctx, provider, sourceID)
	if err == nil && existing != "" {
		out.ConversationID, out.Status = existing, "skipped"
		return out
	}
	if err == nil {
		out.ConversationID, err = h.createImport(ctx, provider, sourceID, projectID)
	}
	if err != nil {
		h.logger.WarnContext(ctx, "import provider conversation", "provider", provider, "error", err)
		out.Status, out.Message = "failed", err.Error()
	} else {
		out.Status = "imported"
	}
	return out
}

func (h *HistoryImporter) imported(ctx context.Context, provider contract.Provider, sourceID string) (string, error) {
	id, found, err := h.repo.ImportedConversation(ctx, provider, sourceID)
	if err != nil {
		return "", fmt.Errorf("check native import receipt: %w", err)
	}
	if !found {
		return "", nil
	}
	return id, nil
}

func (h *HistoryImporter) createImport(ctx context.Context, provider contract.Provider, sourceID, projectID string) (string, error) {
	id, err := h.conv.NewID()
	if err != nil {
		return "", fmt.Errorf("assign imported conversation ID: %w", err)
	}
	err = h.runtime.Import(ctx, id, provider, sourceID, func(ctx context.Context, result *ImportResult) error {
		return h.commitImport(ctx, result, projectID)
	})
	if err != nil {
		return "", fmt.Errorf("import native conversation: %w", err)
	}
	return id, nil
}

func (h *HistoryImporter) commitImport(ctx context.Context, result *ImportResult, projectID string) error {
	id, now := result.Session.OwnerID, h.clock.Now().UnixMilli()
	if err := h.convRepo.InsertImportedConversation(
		ctx, id, result.Session.ID, conversation.Preview(result.Title, 200), conversation.Preview(result.LastPrompt, 160),
		result.CreatedAt.UnixMilli(), now, projectID,
	); err != nil {
		return fmt.Errorf("write imported conversation: %w", err)
	}
	if err := h.repo.RecordImport(ctx, result.Provider, result.SourceID, id); err != nil {
		return fmt.Errorf("save native import receipt: %w", err)
	}
	row, err := h.conv.ReadRecord(ctx, id)
	if err != nil {
		return fmt.Errorf("reload imported conversation: %w", err)
	}
	if err := h.conv.Commit(ctx, h.conv.NewChangeUnit(ctx, &row, now, true)); err != nil {
		return fmt.Errorf("commit imported conversation: %w", err)
	}
	return nil
}

func importProvider(provider contract.Provider) bool {
	return provider == contract.ProviderCodex || provider == contract.ProviderClaude
}

func isValidNativeHistoryID(id string) bool {
	if len(id) == 0 || len(id) > 128 {
		return false
	}
	for i := range len(id) {
		ch := id[i]
		isAlphaNum := (ch >= '0' && ch <= '9') || (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z')
		if i == 0 && !isAlphaNum {
			return false
		}
		if !isAlphaNum && ch != '_' && ch != '-' {
			return false
		}
	}
	return true
}
