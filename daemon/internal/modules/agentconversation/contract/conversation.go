package contract

import (
	"context"
	"time"
)

// List segments of the main list (B15). Pinned and recent exclude archived sessions; archiving
// clears pinned, so archived is one segment.
const (
	SegmentPinned   = "pinned"
	SegmentRecent   = "recent"
	SegmentArchived = "archived"
)

// List page sizes.
const (
	DefaultListLimit = 50
	MaxListLimit     = 200
)

// Conversation is the summary of a main session used by list pages and pushes. Version is the
// session's last_seq; a client keeps the summary with the highest version.
type Conversation struct {
	ID                      string              `json:"conversation_id"`
	Version                 int64               `json:"version"`
	Provider                Provider            `json:"provider"`
	AgentID                 string              `json:"agent_id,omitempty"`
	Title                   string              `json:"title"`
	Cwd                     string              `json:"cwd"`
	Status                  string              `json:"status"` // StatusIdle | StatusRunning
	Archived                bool                `json:"archived"`
	Pinned                  bool                `json:"pinned"`
	QueueCount              int32               `json:"queue_count"`
	PendingInteractionCount int32               `json:"pending_interaction_count"`
	BackgroundTasks         int32               `json:"background_tasks,omitempty"`
	CreatedAt               time.Time           `json:"created_at"`
	LastTurnSentAt          time.Time           `json:"last_turn_sent_at"`
	Completion              *CompletionPosition `json:"completion,omitempty"`
	ReadCompletionSeq       int64               `json:"read_completion_seq,omitempty"`
	ParentSessionID         string              `json:"parent_session_id,omitempty"`
}

// ListQuery selects one segment page; Cursor is the opaque NextCursor of the previous page.
type ListQuery struct {
	Segment string
	Cursor  string
	Limit   int32
}

// SearchQuery finds main sessions whose title contains Query.
type SearchQuery struct {
	Query  string
	Cursor string
	Limit  int32
}

// ConversationPage is one page of summaries. ProviderPermissions is filled on list pages.
type ConversationPage struct {
	Conversations       []Conversation
	NextCursor          string
	ProviderPermissions []ProviderPermission
}

// Snapshot is a consistent read of a session: summary, settings, recent turns, queue and last seq.
type Snapshot struct {
	Conversation Conversation
	Settings     Settings
	Turns        TurnPage
	Queue        QueueContent
	LastSeq      int64
}

// CreateInput creates a main session. First is an optional SubmitItem JSON submitted in the same
// transaction. RequestID (≤128 characters) makes the command exactly-once (B16).
type CreateInput struct {
	Provider  Provider
	Settings  SettingsPatch
	RequestID string
	First     *string
}

// CreateResult is the created (or previously created) session and its first submission.
type CreateResult struct {
	Conversation Conversation
	Submit       *SubmitResult
}

// ConversationPatch updates summary attributes of a main session.
type ConversationPatch struct {
	Title    *string `json:"title,omitempty"`
	Archived *bool   `json:"archived,omitempty"`
	Pinned   *bool   `json:"pinned,omitempty"`
}

// ConversationService backs the gateway's conversation reads and commands. Archive, pin, rename
// and delete apply to main sessions only (a child gets ErrDelegationDeleteNotAllowed).
type ConversationService interface {
	ListConversations(ctx context.Context, query ListQuery) (ConversationPage, error)
	SearchConversations(ctx context.Context, query SearchQuery) (ConversationPage, error)
	GetConversation(ctx context.Context, id string, turnLimit int32) (Snapshot, error)
	ListTurns(ctx context.Context, id string, beforeIndex int64, limit int32) (TurnPage, error)
	GetTurnNavigation(ctx context.Context, id string, query TurnNavigationQuery) (TurnNavigationPage, error)
	ListEvents(ctx context.Context, id string, afterSeq int64, limit int32) (EventPage, error)
	CreateConversation(ctx context.Context, input *CreateInput) (CreateResult, error)
	UpdateConversation(ctx context.Context, id string, patch ConversationPatch) error
	MarkCompletionRead(ctx context.Context, id string, shown CompletionPosition) error
	UpdateSettings(ctx context.Context, id string, patch SettingsPatch) error
	DeleteConversation(ctx context.Context, id string) error
	ListResources(ctx context.Context, id string, beforeSeq int64, limit int32) (ResourcePage, error)
	ReadUsage(ctx context.Context, provider Provider, id string, force bool) (ProviderUsage, error)
	StopBackgroundTasks(ctx context.Context, id string) error
	ReadChange(ctx context.Context, id, itemID string, index int32) (FileEdit, error)
	CompactConversation(ctx context.Context, id, requestID string) (turnID string, err error)
	SaveProviderPermission(ctx context.Context, conversationID string, permission ProviderPermission) error
}
