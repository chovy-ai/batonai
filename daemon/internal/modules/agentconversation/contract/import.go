package contract

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ErrImportRunning reports that the local workspace already has an active import.
var ErrImportRunning = errs.New(201012, "conversation_import_running", "another history import is running")

// ImportPage returns provider-native sessions annotated with any existing BatonAI copy.
type ImportPage struct {
	Candidates []ImportCandidate
	NextCursor string
}

// ImportCandidate includes preview metadata and any existing copy.
type ImportCandidate struct {
	agentrun.NativeCandidate
	ImportedID string
}

// ImportBatch imports an explicit selection into an optional list project.
type ImportBatch struct {
	Provider  Provider
	SourceIDs []string
	ProjectID string
}

// ImportOutcome reports each requested source independently.
type ImportOutcome struct {
	SourceID       string
	ConversationID string
	Status         string
	Message        string
}

// ImporterService lists and imports provider-native conversation history.
type ImporterService interface {
	ListNativeHistory(ctx context.Context, provider Provider, cursor string) (ImportPage, error)
	ImportNativeHistory(ctx context.Context, input *ImportBatch) ([]ImportOutcome, error)
}
