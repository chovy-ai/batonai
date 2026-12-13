package contract

import "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"

// Provider runtime types owned by agentrun, re-exported for the module's biz packages, which drive
// the provider through an interface they define and may not import infra. They are not part of
// ConversationService, QueueService or Sessions.
type (
	// ProviderSpec opens a provider session.
	ProviderSpec = agentrun.Spec
	// ProviderInput is one input sent to or steered into a provider turn.
	ProviderInput = agentrun.Input
	// ProviderAttachment is a local file passed with provider input.
	ProviderAttachment = agentrun.Attachment
	// ProviderEvent is one ordered event of a provider session.
	ProviderEvent = agentrun.Event
	// ProviderEventType identifies a ProviderEvent's payload.
	ProviderEventType = agentrun.EventType
	// ProviderDelta appends streamed text to an item.
	ProviderDelta = agentrun.Delta
	// DeltaField selects the item field a ProviderDelta appends to.
	DeltaField = agentrun.DeltaField
	// ProviderFailureError explains a failed provider turn or session.
	ProviderFailureError = agentrun.FailureError
	// UsageScope selects the native session whose account quota is read.
	UsageScope = agentrun.UsageScope
)

// Provider event types and delta fields.
const (
	ProviderSessionUpdated       = agentrun.EventSessionUpdated
	ProviderBackgroundTask       = agentrun.EventBackgroundTask
	ProviderTurnStarted          = agentrun.EventTurnStarted
	ProviderItemStarted          = agentrun.EventItemStarted
	ProviderItemUpdated          = agentrun.EventItemUpdated
	ProviderItemDelta            = agentrun.EventItemDelta
	ProviderItemCompleted        = agentrun.EventItemCompleted
	ProviderInteractionRequested = agentrun.EventInteractionRequested
	ProviderInteractionResolved  = agentrun.EventInteractionResolved
	ProviderTurnCompleted        = agentrun.EventTurnCompleted
	ProviderSessionFailed        = agentrun.EventSessionFailed

	DeltaText   = agentrun.DeltaText
	DeltaOutput = agentrun.DeltaOutput
)

// ErrUnknownProviderSession means no provider handle is open for a native session: never opened,
// forgotten, or closed by agentrun.
var ErrUnknownProviderSession = agentrun.ErrUnknownSession
