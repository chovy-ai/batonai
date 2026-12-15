package biz

import (
	"context"
	"errors"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

// ErrRecordNotFound is returned by Store when a requested row does not exist.
var ErrRecordNotFound = errors.New("conversation record not found")

// ErrSessionClosed is returned by Store when a write reaches a closed session (C27).
var ErrSessionClosed = errors.New("conversation session closed")

// OutboxEntry is written atomically alongside conversation state mutations (C18).
type OutboxEntry struct {
	Topic    string
	DedupKey string
	Payload  any
}

// InProgressItem holds accumulated Redis text/output state for an unfinished item (C16).
type InProgressItem struct {
	Text        string
	Output      string
	TextUTF16   int
	OutputUTF16 int
	LatestItem  string // JSON of latest item.updated if any
}

// ProgressApplyInput is one in-progress event (item.delta or item.updated) applied to Redis.
type ProgressApplyInput struct {
	Seq        int64
	ItemID     string
	EventType  string // "item.delta" or "item.updated"
	Field      string // "text" or "output" (for item.delta)
	Delta      string
	DeltaUTF16 int
	ItemJSON   string // full JSON for item.updated
	HasText    bool
	Text       string
	TextUTF16  int
	HasOutput  bool
	Output     string
	OutUTF16   int
}

// ProgressDeltaPush describes one live push to emit after Redis commits a progress segment (§7.4).
type ProgressDeltaPush struct {
	ItemID   string
	Op       string // "append" or "replace"
	Field    string
	Content  string
	Offset   int
	ItemJSON string
}

// ProgressApplyResult reports the outcome of applying a contiguous in-progress segment in Redis.
type ProgressApplyResult struct {
	AckedSeq int64
	Rejected bool
	Pushes   []ProgressDeltaPush
}

// StreamState stores ephemeral per-conversation report cursors and in-progress item content in Redis (C16).
type StreamState interface {
	GetAckedSeq(ctx context.Context, conversationID, instanceID string) (int64, error)
	AdvanceCursorFloor(ctx context.Context, conversationID, instanceID string, floor int64) error
	ApplyProgressSegment(ctx context.Context, conversationID, instanceID string, pgAckedSeq int64, events []ProgressApplyInput) (ProgressApplyResult, error)
	ReadItems(ctx context.Context, conversationID string, itemIDs []string) (map[string]InProgressItem, error)
	DeleteItems(ctx context.Context, conversationID string, itemIDs []string) error
}

// PushHint notifies clients of a durable conversation event seq.
type PushHint struct {
	WorkspaceID    string
	ConversationID string
	Seq            int64
}

// PushDelta streams live text/output deltas or replaced in-progress items to clients.
type PushDelta struct {
	WorkspaceID    string
	ConversationID string
	ItemID         string
	Op             string
	Field          string
	Content        string
	Offset         int
	ItemJSON       string
}

// Pusher broadcasts hint and delta messages to gateway instances.
type Pusher interface {
	PublishHint(ctx context.Context, hint PushHint) error
	PublishDelta(ctx context.Context, delta *PushDelta) error
}

// DurableSegmentResult summarizes one committed PostgreSQL ingestion transaction.
type DurableSegmentResult struct {
	WorkspaceID    string
	AckedSeq       int64
	LastSeq        int64
	Rejected       bool
	CompletedItems []string // item IDs whose Redis keys can be deleted after commit
}

// SubmissionRecord is one queued user submission waiting to run.
type SubmissionRecord struct {
	ID      string
	Text    string
	Compact bool
	Model   string
	Effort  string
	Speed   string
}

// Store is the single-module PostgreSQL repository for conversation (all transactions live inside Store).
type Store interface {
	CreateSession(ctx context.Context, sess *contract.Conversation) error
	GetSession(ctx context.Context, id string) (contract.Conversation, error)
	ListSessions(ctx context.Context, workspaceID string, includeArchived bool, limit int) ([]contract.Conversation, error)
	UpdateSession(ctx context.Context, in *contract.UpdateInput, permCmd *CommandRecord, now time.Time) (contract.Conversation, error)
	DeleteSession(ctx context.Context, id string, closeCmd *CommandRecord, now time.Time) error
	ListSessionsBySandbox(ctx context.Context, sandboxID string) ([]contract.Conversation, error)

	SubmitInput(ctx context.Context, sessionID string, sub *SubmissionRecord, newTurn *contract.Turn, msgID string, now time.Time) (started bool, lastSeq int64, err error)
	RecordSteerMessage(ctx context.Context, sessionID, turnID, msgID, text string, cmd *CommandRecord, now time.Time) (int64, error)
	RequestInterrupt(ctx context.Context, sessionID, cmdID, nextTurnID string, now time.Time) (InterruptResult, error)
	RecordInteractionResponse(ctx context.Context, sessionID, interactionID, status, answerJSON string, cmd *CommandRecord, now time.Time) (lastSeq int64, err error)

	CreateTurnCommand(ctx context.Context, sessionID string, cmd *CommandRecord, now time.Time) (created bool, err error)
	InsertCommand(ctx context.Context, sessionID string, cmd *CommandRecord, now time.Time) error
	ListPendingCommands(ctx context.Context, sandboxID string, limit int) ([]contract.Command, error)
	MarkCommandsDelivered(ctx context.Context, sandboxID string, ids []string, now time.Time) error
	ClaimCommand(ctx context.Context, sandboxID, commandID, instanceID string, now time.Time) (string, error)
	PurgeCommandsBefore(ctx context.Context, cutoff time.Time) (int64, error)
	CloseSession(ctx context.Context, sessionID, reason string, now time.Time) (lastSeq int64, err error)
	FailClaimedTurnCommand(ctx context.Context, sandboxID, commandID string, code int64, msg, nextTurnID string, now time.Time) (sessionID string, lastSeq int64, err error)
	ListUndispatchedTurns(ctx context.Context, startedBefore time.Time, limit int) ([]TurnRef, error)
	FailUndispatchedTurn(ctx context.Context, sessionID, turnID string, code int64, msg, nextTurnID string, now time.Time) (lastSeq int64, err error)

	ListTurns(ctx context.Context, sessionID string) ([]contract.Turn, error)
	GetTurn(ctx context.Context, turnID string) (contract.Turn, error)
	GetRunningTurn(ctx context.Context, sessionID string) (contract.Turn, bool, error)
	ListItems(ctx context.Context, sessionID, turnID string) ([]contract.TurnItem, error)
	GetItem(ctx context.Context, sessionID, itemID string) (contract.TurnItem, error)
	ListEvents(ctx context.Context, sessionID string, afterSeq int64, limit int) ([]contract.Event, error)
	ListHistoryLines(ctx context.Context, sessionID string, limit int) ([]HistoryLine, error)
	FirstUserMessageText(ctx context.Context, sessionID string) (string, error)
	GetTurnSubmission(ctx context.Context, turnID string) (SubmissionRecord, bool, error)

	ResumeQueue(ctx context.Context, sessionID, newTurnID string, now time.Time) (startedTurnID string, lastSeq int64, err error)
	ClearQueue(ctx context.Context, sessionID string) error
	SetProviderPermission(ctx context.Context, workspaceID, userID, provider, mode string) error
	GetProviderPermission(ctx context.Context, workspaceID, userID, provider string) (string, error)

	GetNativeSession(ctx context.Context, id string) (NativeRecord, error)
	PrepareTurnNative(ctx context.Context, sessionID, turnID, newNativeID, provider, home string, retireOld bool, reason, closeCmdID string, now time.Time) (nativeID, retiredID string, err error)
	AdvanceReportCursor(ctx context.Context, sessionID, instanceID string, ackedSeq int64) error
	ApplyDurableSegment(ctx context.Context, sessionID, instanceID string, firstSeq int64, expectedFloor int64, events []contract.ExecutionEvent, flushedItems map[string]InProgressItem, nextTurnID string, now time.Time) (DurableSegmentResult, error)
	RecoverSessionAfterRestart(ctx context.Context, sessionID, newInstanceID string, flushedItems map[string]InProgressItem, now time.Time) (lastSeq int64, recovered bool, itemIDs []string, err error)
	MarkTitleGenerating(ctx context.Context, sessionID string) (bool, error)
	ApplyGeneratedTitle(ctx context.Context, sessionID, title string, now time.Time) (int64, error)
	PurgeEventsBefore(ctx context.Context, cutoff time.Time) (int64, error)
}

// IDGen generates unique IDs.
type IDGen interface {
	NewID() (string, error)
}

// Clock provides current UTC time.
type Clock interface {
	Now() time.Time
}
