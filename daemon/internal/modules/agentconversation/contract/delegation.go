package contract

import (
	"context"

	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrDelegationNotFound reports a child conversation that does not exist or was not created by the caller.
	ErrDelegationNotFound = errs.New(201013, "delegation_not_found", "delegated conversation not found")
	// ErrDelegationNotAllowed reports a caller that cannot delegate: a child, archived, or without a running turn.
	ErrDelegationNotAllowed = errs.New(201014, "delegation_not_allowed", "this conversation cannot delegate now")
	// ErrInvalidDelegationToken reports a token that does not match the calling conversation.
	ErrInvalidDelegationToken = errs.New(201015, "invalid_delegation_token", "delegation token is invalid")
	// ErrDelegationDeleteNotAllowed reports an attempt to delete or archive a child conversation on its own.
	ErrDelegationDeleteNotAllowed = errs.New(201016, "delegation_delete_not_allowed", "a delegated conversation follows its parent")
)

// DelegationCaller is the conversation a delegation tool call acts for and its token.
type DelegationCaller struct {
	ConversationID string
	Token          string
}

// DelegationInput asks for a delegated child conversation that runs Task as its first turn.
type DelegationInput struct {
	Provider        Provider
	Task            string
	Title           string
	Model           string
	ReasoningEffort string
}

// DelegationTarget is a provider a conversation can delegate to, with its models.
type DelegationTarget struct {
	Provider Provider
	Models   []Model
}

// Delegation is a child conversation as its parent's agent sees it. Status follows the parent's
// entry item: in_progress, completed, failed or cancelled. Result is the child's final answer.
type Delegation struct {
	ConversationID string     `json:"conversation_id"`
	Title          string     `json:"title"`
	Provider       Provider   `json:"provider"`
	Status         ItemStatus `json:"status"`
	Result         string     `json:"result,omitempty"`
	Error          *Reason    `json:"error,omitempty"`
}

// DelegationService handles conversation-authenticated delegation tool calls (9.3.27).
type DelegationService interface {
	ListDelegationTargets(context.Context, DelegationCaller) ([]DelegationTarget, error)
	CreateDelegation(context.Context, DelegationCaller, *DelegationInput) (Delegation, error)
	ReadDelegation(ctx context.Context, caller DelegationCaller, childID string) (Delegation, error)
	CancelDelegation(ctx context.Context, caller DelegationCaller, childID string) (Delegation, error)
}
