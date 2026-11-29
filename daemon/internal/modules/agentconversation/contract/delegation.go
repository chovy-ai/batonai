package contract

import (
	"context"
	"encoding/json"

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

// ChildInput specifies a child owned by this module under any runtime parent.
type ChildInput struct {
	ParentSessionID string
	Provider        Provider
	Title           string
	Cwd             string
	Model           string
	ReasoningEffort string
	PermissionMode  PermissionMode
}

// Child identifies the created owner row and runtime session.
type Child struct {
	ConversationID string
	SessionID      string
}

// SessionEventObserver receives committed events; callbacks must return promptly.
type SessionEventObserver func(context.Context, string, string, []Event)

// ToolLaunch is composition-time configuration for tools owned by another module.
type ToolLaunch struct {
	Name         string
	Args         []string
	Tools        []string
	TokenPrefix  string
	Instructions string
	Mentions     func(json.RawMessage) string
}
