package conversation

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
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
}

// NativeRepository reads and writes native sessions.
type NativeRepository interface {
	Native(ctx context.Context, id string) (NativeRow, error)
	InsertNative(ctx context.Context, row *NativeRow) error
	SaveNative(ctx context.Context, id, nativeRef, status string) error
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
}

// InteractionRepository reads and writes interactions.
type InteractionRepository interface {
	Interaction(ctx context.Context, sessionID, id string) (record interaction.Record, ok bool, err error)
	InsertInteraction(ctx context.Context, sessionID string, record *interaction.Record) error
	SaveInteraction(ctx context.Context, sessionID string, record *interaction.Record) error
	PendingInteractions(ctx context.Context, sessionID string) ([]interaction.Record, error)
	TurnInteractions(ctx context.Context, sessionID, turnID string) ([]interaction.Record, error)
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
