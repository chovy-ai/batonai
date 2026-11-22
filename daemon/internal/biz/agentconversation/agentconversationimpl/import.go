package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

var nativeHistoryID = regexp.MustCompile(`^[0-9A-Za-z][0-9A-Za-z_-]{0,127}$`)

// ListNativeHistory reads provider metadata and marks already-imported sources.
func (s *Service) ListNativeHistory(ctx context.Context, provider biz.Provider, cursor string) (biz.ImportPage, error) {
	if !importProvider(provider) || len(cursor) > 4096 {
		return biz.ImportPage{}, errs.ErrInvalidArgument
	}
	page, err := s.agents.ListHistory(ctx, provider, cursor)
	if err != nil {
		return biz.ImportPage{}, fmt.Errorf("list import candidates: %w", err)
	}
	var out biz.ImportPage
	out.NextCursor = page.NextCursor
	for i := range page.Sessions {
		entry := &page.Sessions[i]
		imported, err := s.imported(ctx, provider, entry.ID)
		if err != nil {
			return biz.ImportPage{}, err
		}
		out.Candidates = append(out.Candidates, biz.ImportCandidate{NativeCandidate: *entry, ImportedID: imported})
	}
	return out, nil
}

func importProvider(provider biz.Provider) bool {
	return provider == agentrun.ProviderCodex || provider == agentrun.ProviderClaude
}

// ImportNativeHistory branches and records each requested source, returning per-row outcomes.
func (s *Service) ImportNativeHistory(ctx context.Context, input *biz.ImportBatch) ([]biz.ImportOutcome, error) {
	if err := s.validateImport(ctx, input); err != nil {
		return nil, err
	}
	if !s.imports.TryLock() {
		return nil, biz.ErrImportRunning
	}
	defer s.imports.Unlock()
	seen := make(map[string]bool)
	outcomes := make([]biz.ImportOutcome, 0, len(input.SourceIDs))
	for _, sourceID := range input.SourceIDs {
		if seen[sourceID] {
			continue
		}
		seen[sourceID] = true
		if err := ctx.Err(); err != nil {
			return outcomes, fmt.Errorf("stop importing native history: %w", err)
		}
		outcomes = append(outcomes, s.importOne(ctx, input.Provider, sourceID, input.ProjectID))
	}
	return outcomes, nil
}

func (s *Service) validateImport(ctx context.Context, input *biz.ImportBatch) error {
	if !importProvider(input.Provider) || len(input.SourceIDs) == 0 || len(input.SourceIDs) > 100 {
		return errs.ErrInvalidArgument
	}
	for _, id := range input.SourceIDs {
		if !nativeHistoryID.MatchString(id) {
			return errs.ErrInvalidArgument
		}
	}
	if input.ProjectID == "" || input.ProjectID == "unassigned" {
		return nil
	}
	_, err := s.queries(ctx).FolderProjectByID(ctx, input.ProjectID)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("import project is unavailable: %w", errs.ErrInvalidArgument)
	}
	if err != nil {
		return fmt.Errorf("read import project: %w", err)
	}
	return nil
}

func (s *Service) importOne(ctx context.Context, provider biz.Provider, sourceID, projectID string) biz.ImportOutcome {
	out := biz.ImportOutcome{SourceID: sourceID}
	existing, err := s.imported(ctx, provider, sourceID)
	if err == nil && existing != "" {
		out.ConversationID, out.Status = existing, "skipped"
		return out
	}
	if err == nil {
		out.ConversationID, err = s.createImport(ctx, provider, sourceID, projectID)
	}
	if err != nil {
		s.logger.WarnContext(ctx, "import provider conversation", "provider", provider, "error", err)
		out.Status, out.Message = "failed", err.Error()
	} else {
		out.Status = "imported"
	}
	return out
}

func (s *Service) imported(ctx context.Context, provider biz.Provider, sourceID string) (string, error) {
	id, err := s.queries(ctx).ImportedConversation(ctx, db.ImportedConversationParams{
		Provider: string(provider), SourceNativeID: sourceID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("check native import receipt: %w", err)
	}
	return id, nil
}

func (s *Service) createImport(ctx context.Context, provider biz.Provider, sourceID, projectID string) (string, error) {
	id, err := s.id()
	if err != nil {
		return "", err
	}
	err = s.agents.Import(ctx, &agentrun.ImportInput{
		Owner: agentrun.Owner{Kind: ownerKind, ID: id}, Provider: provider, SourceID: sourceID,
	}, func(ctx context.Context, result *agentrun.ImportResult) error {
		return s.commitImport(ctx, result, projectID)
	})
	if err != nil {
		return "", fmt.Errorf("import native conversation: %w", err)
	}
	return id, nil
}

func (s *Service) commitImport(ctx context.Context, result *agentrun.ImportResult, projectID string) error {
	q, id := s.queries(ctx), result.Session.Owner.ID
	now := s.clock.Now().UnixMilli()
	if err := q.InsertImportedConversation(ctx, db.InsertImportedConversationParams{
		ID: id, SessionID: result.Session.ID, Title: preview(result.Source.Title, 200), LastMessagePreview: preview(result.LastPrompt, 160),
		CreatedAt: result.Source.CreatedAt.UnixMilli(), UpdatedAt: now, ProjectID: stringValue(projectID),
	}); err != nil {
		return fmt.Errorf("write imported conversation: %w", err)
	}
	if err := q.RecordImport(ctx, db.RecordImportParams{
		Provider: string(result.Source.Provider), SourceNativeID: result.Source.ID, ConversationID: id,
	}); err != nil {
		return fmt.Errorf("save native import receipt: %w", err)
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return err
	}
	return s.commit(ctx, &change{ctx: ctx, q: q, row: row, now: now, summary: true, agents: s.agents})
}
