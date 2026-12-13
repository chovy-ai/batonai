package conversation

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/list"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

// Stored rows. Empty strings and zero numbers stand for absent values; times are Unix
// milliseconds, as stored.

// SessionRow is the stored state of one session.
type SessionRow struct {
	ID                    string
	ParentSessionID       string
	RootSessionID         string
	ParentItemID          string
	AgentID               string
	Provider              contract.Provider
	Cwd                   string
	Settings              contract.Settings
	ActiveNativeSessionID string
	LastSeq               int64
	Title                 string
	TitleState            string
	Pinned                bool
	Archived              bool
	LastTurnSentAt        int64
	CompletionSeq         int64
	ReadCompletionSeq     int64
	ClientRequestID       string
	RequestFingerprint    string
	CreatedAt             int64
}

// Activity is a session's counts, computed on read.
type Activity struct {
	RunningTurnID       string
	QueueCount          int64
	HiddenCount         int64
	PendingInteractions int64
	BackgroundTasks     int64
}

// NativeRow is one native session (B17).
type NativeRow struct {
	ID        string
	SessionID string
	Provider  contract.Provider
	Home      string
	NativeRef string
	Status    string
	Reason    string
	CreatedAt int64
}

// TurnRow is one turn. Usage holds only the stored fields.
type TurnRow struct {
	ID                   string
	SessionID            string
	Seq                  int64
	NativeSessionID      string
	Status               contract.TurnStatus
	Reason               *contract.Reason
	InterruptRequestedAt int64
	InterruptCode        int64
	Usage                *contract.Usage
	ClientRequestID      string
	StartedAt            int64
	EndedAt              int64
}

// ItemRow is one item snapshot, stored at the seq of its first event.
type ItemRow struct {
	ItemID    string
	TurnID    string
	Seq       int64
	Kind      contract.ItemKind
	Status    contract.ItemStatus
	Payload   string
	UpdatedAt int64
}

// TaskRow mirrors one provider background task.
type TaskRow struct {
	SessionID   string
	TaskRef     string
	TurnID      string
	ItemID      string
	Description string
	Summary     string
	Status      contract.ItemStatus
}

// MessageLine is one message text of a session's history.
type MessageLine struct {
	Seq     int64
	TurnSeq int64
	Text    string
}

// ItemLine is one item payload of a session's history.
type ItemLine struct {
	Seq     int64
	TurnSeq int64
	Payload string
}

// ResourceFile is one attachment of a message, for the resources panel. File carries the
// attached ID and name only.
type ResourceFile struct {
	Seq       int64
	TurnID    string
	MessageID string
	File      contract.FileRef
}

// TurnBounds are the first and last turn seq of a session and its turn count.
type TurnBounds struct {
	First int64
	Last  int64
	Count int64
}

// SessionRepository reads and writes session rows.
type SessionRepository interface {
	// Session reads a session; ok is false when it does not exist.
	Session(ctx context.Context, id string) (row SessionRow, ok bool, err error)
	// Sessions reads the existing sessions among ids.
	Sessions(ctx context.Context, ids []string) ([]SessionRow, error)
	SaveSession(ctx context.Context, row *SessionRow) error
	Activity(ctx context.Context, sessionID string) (Activity, error)
	// CompletionTurnID is the turn of the session's completion_seq event.
	CompletionTurnID(ctx context.Context, sessionID string) (string, error)
	// WaitingQueues lists sessions whose queue can take a free slot, first come first served.
	WaitingQueues(ctx context.Context) ([]string, error)
	// InsertSession inserts a new session row with its settings, title and receipt.
	InsertSession(ctx context.Context, row *SessionRow) error
	// SessionForRequest reads the main session created with a client request ID.
	SessionForRequest(ctx context.Context, requestID string) (row SessionRow, ok bool, err error)
	// DeleteSession deletes a session row; the module's tables cascade.
	DeleteSession(ctx context.Context, id string) error
	// ChildSessions lists direct children by creation time.
	ChildSessions(ctx context.Context, id string) ([]SessionRow, error)
	// DescendantSessionIDs lists every session under a root by creation time.
	DescendantSessionIDs(ctx context.Context, rootID string) ([]string, error)
	// SessionIDsByAgent lists the sessions of one agent definition by creation time.
	SessionIDsByAgent(ctx context.Context, agentID string) ([]string, error)
	// RecentChildCwds lists distinct child cwds, newest first.
	RecentChildCwds(ctx context.Context, limit int64) ([]string, error)
	// ListSegment reads one keyset page of a main-list segment after cursor.
	ListSegment(ctx context.Context, segment list.Segment, after list.Cursor, limit int64) ([]SessionRow, error)
	// SearchSessions reads one keyset page of main sessions whose title contains query.
	SearchSessions(ctx context.Context, query string, after list.Cursor, limit int64) ([]SessionRow, error)
	// RecoverableSessionIDs lists sessions with a running turn, an open background task, a
	// pending interaction or a queued submission.
	RecoverableSessionIDs(ctx context.Context) ([]string, error)
	// ProviderPermissions lists the stored default permission of every provider.
	ProviderPermissions(ctx context.Context) ([]contract.ProviderPermission, error)
	// SaveProviderPermission stores a provider's default permission.
	SaveProviderPermission(ctx context.Context, permission contract.ProviderPermission) error
}

// NativeRepository reads and writes native sessions.
type NativeRepository interface {
	Native(ctx context.Context, id string) (NativeRow, error)
	InsertNative(ctx context.Context, row *NativeRow) error
	SaveNative(ctx context.Context, id, nativeRef, status string) error
	// NativeSessions lists a session's native sessions by creation time.
	NativeSessions(ctx context.Context, sessionID string) ([]NativeRow, error)
}

// TurnRepository reads and writes turns.
type TurnRepository interface {
	NextTurnSeq(ctx context.Context, sessionID string) (int64, error)
	InsertTurn(ctx context.Context, row *TurnRow) error
	SaveTurn(ctx context.Context, row *TurnRow) error
	Turn(ctx context.Context, sessionID, id string) (row TurnRow, ok bool, err error)
	RunningTurn(ctx context.Context, sessionID string) (row TurnRow, ok bool, err error)
	LatestTurn(ctx context.Context, sessionID string) (row TurnRow, ok bool, err error)
	// CountOtherRunningTurns counts running turns of every other session.
	CountOtherRunningTurns(ctx context.Context, sessionID string) (int64, error)
	// TurnForRequest reads the compaction turn opened with a client request ID.
	TurnForRequest(ctx context.Context, sessionID, requestID string) (row TurnRow, ok bool, err error)
	// TurnsBefore lists turns with a seq below beforeSeq, newest first.
	TurnsBefore(ctx context.Context, sessionID string, beforeSeq, limit int64) ([]TurnRow, error)
	// TurnBounds reads the session's first and last turn seq and its turn count.
	TurnBounds(ctx context.Context, sessionID string) (TurnBounds, error)
	// NavigationBefore lists turns below beforeSeq, newest first, with their previews.
	NavigationBefore(ctx context.Context, sessionID string, beforeSeq, limit int64) ([]contract.TurnNavigationEntry, error)
	// NavigationAfter lists turns above afterSeq, oldest first, with their previews.
	NavigationAfter(ctx context.Context, sessionID string, afterSeq, limit int64) ([]contract.TurnNavigationEntry, error)
	// LatestContext reads the newest stored context measurement; ok is false when none.
	LatestContext(ctx context.Context, sessionID string) (usage contract.ContextUsage, ok bool, err error)
}

// ContentRepository reads and writes events, items and messages.
type ContentRepository interface {
	InsertEvent(ctx context.Context, sessionID string, event *contract.Event) error
	Item(ctx context.Context, sessionID, itemID string) (row ItemRow, ok bool, err error)
	// UpsertItem keeps the first seq, turn and kind of an existing item.
	UpsertItem(ctx context.Context, sessionID string, row *ItemRow) error
	// InsertMessage stores a message with its files.
	InsertMessage(ctx context.Context, sessionID string, message *contract.Message) error
	// RecentMessages lists message texts through a turn seq, newest first.
	RecentMessages(ctx context.Context, sessionID string, throughTurnSeq, limit int64) ([]MessageLine, error)
	// RecentAssistantTexts lists completed assistant_text items through a turn seq, newest first.
	RecentAssistantTexts(ctx context.Context, sessionID string, throughTurnSeq, limit int64) ([]ItemLine, error)
	// Events lists events after a seq in seq order.
	Events(ctx context.Context, sessionID string, afterSeq, limit int64) ([]contract.Event, error)
	// Event reads one event; ok is false when it does not exist (or was purged).
	Event(ctx context.Context, sessionID string, seq int64) (event contract.Event, ok bool, err error)
	// FirstRetainedSeq is the oldest retained event seq other than the completion event; 0 when none.
	FirstRetainedSeq(ctx context.Context, sessionID string) (int64, error)
	// PurgeEvents deletes events created before cutoff (Unix ms), except each session's
	// completion event, and returns how many it deleted.
	PurgeEvents(ctx context.Context, cutoff int64) (int64, error)
	// TurnItems lists the items of the given turns in seq order.
	TurnItems(ctx context.Context, sessionID string, turnIDs []string) ([]ItemRow, error)
	// TurnSteps lists a turn's top-level steps after an item seq in seq order.
	TurnSteps(ctx context.Context, sessionID, turnID string, afterSeq, limit int64) ([]ItemRow, error)
	// LastAssistantText reads a turn's last non-empty assistant_text item.
	LastAssistantText(ctx context.Context, sessionID, turnID string) (row ItemRow, ok bool, err error)
	// ResourceItems lists settled items with file changes or an image before a seq, newest first.
	ResourceItems(ctx context.Context, sessionID string, beforeSeq, limit int64) ([]ItemRow, error)
	// IncompleteChanges reports whether any settled item reported incomplete file changes.
	IncompleteChanges(ctx context.Context, sessionID string) (bool, error)
	// Messages lists the messages of the given turns in seq order with their files (ID and
	// attached name only).
	Messages(ctx context.Context, sessionID string, turnIDs []string) ([]contract.Message, error)
	// FirstUserMessage reads the text of the first non-steered message; ok is false when none.
	FirstUserMessage(ctx context.Context, sessionID string) (text string, ok bool, err error)
	// ResourceFiles lists message attachments before a seq, newest message first.
	ResourceFiles(ctx context.Context, sessionID string, beforeSeq, limit int64) ([]ResourceFile, error)
}

// InteractionRepository reads and writes interactions.
type InteractionRepository interface {
	Interaction(ctx context.Context, sessionID, id string) (record interaction.Record, ok bool, err error)
	InsertInteraction(ctx context.Context, sessionID string, record *interaction.Record) error
	SaveInteraction(ctx context.Context, sessionID string, record *interaction.Record) error
	PendingInteractions(ctx context.Context, sessionID string) ([]interaction.Record, error)
	TurnInteractions(ctx context.Context, sessionID, turnID string) ([]interaction.Record, error)
	// InteractionsOfTurns lists the interactions of the given turns by creation time.
	InteractionsOfTurns(ctx context.Context, sessionID string, turnIDs []string) ([]interaction.Record, error)
	// ListInteractions lists a session's interactions by creation time, optionally pending only.
	ListInteractions(ctx context.Context, sessionID string, pendingOnly bool) ([]interaction.Record, error)
}

// QueueRepository reads and writes a session's queue and submissions.
type QueueRepository interface {
	// Queue reads the queue state; a session without a stored queue has the zero state.
	Queue(ctx context.Context, sessionID string) (queue.State, error)
	SaveQueue(ctx context.Context, sessionID string, state *queue.State) error
	QueuedSubmissions(ctx context.Context, sessionID string) ([]queue.Row, error)
	Submission(ctx context.Context, sessionID, id string) (row queue.Row, ok bool, err error)
	SubmissionForRequest(ctx context.Context, sessionID, requestID string) (row queue.Row, ok bool, err error)
	InsertSubmission(ctx context.Context, sessionID string, row *queue.Row) error
	SetSubmissionStatus(ctx context.Context, sessionID, id, status string) error
	SetSubmissionPosition(ctx context.Context, sessionID, id string, position int64) error
	// SetQueuedItem replaces a still-queued submission; false when it is not queued.
	SetQueuedItem(ctx context.Context, sessionID, id, item, privateContext string) (bool, error)
}

// TaskRepository reads and writes background task mirrors.
type TaskRepository interface {
	BackgroundTask(ctx context.Context, sessionID, taskRef string) (row TaskRow, ok bool, err error)
	SaveBackgroundTask(ctx context.Context, row *TaskRow) error
	OpenBackgroundTasks(ctx context.Context, sessionID string) ([]TaskRow, error)
}

// Repository is the module's storage. Every method runs in the transaction carried by ctx, or on
// its own outside one.
type Repository interface {
	SessionRepository
	NativeRepository
	TurnRepository
	ContentRepository
	InteractionRepository
	QueueRepository
	TaskRepository
}
