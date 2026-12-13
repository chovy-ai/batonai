package session

import (
	"fmt"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// MaxEntryTitle bounds the title of a delegation entry item.
const MaxEntryTitle = 200

// KindOf derives a session's kind from its parent.
func KindOf(parentSessionID string) contract.Kind {
	if parentSessionID == "" {
		return contract.KindMain
	}
	return contract.KindDelegation
}

// Depth derives a session's depth: no parent is 0, a parent that is the root is 1, otherwise 2.
func Depth(parentSessionID, rootSessionID string) int {
	switch parentSessionID {
	case "":
		return 0
	case rootSessionID:
		return 1
	default:
		return 2
	}
}

// Root returns the root of a session: itself for a main session.
func Root(id, rootSessionID string) string {
	if rootSessionID == "" {
		return id
	}
	return rootSessionID
}

// Parent is the parent row a child is created under.
type Parent struct {
	ID               string
	RootSessionID    string
	RunningTurnID    string
	InterruptPending bool
}

// CheckChild validates a child spec against its parent. Any session with a running turn without
// an interrupt request may be a parent (B3); the root must be the parent's root. Bad input fails
// with errs.ErrInvalidArgument, a parent without a usable turn with contract.ErrNoRunningTurn.
func CheckChild(parent *Parent, in *contract.ChildInput, providers []contract.Provider) error {
	switch {
	case in == nil || in.ID == "" || strings.TrimSpace(in.Title) == "" || in.Cwd == "":
		return fmt.Errorf("create child without ID, title or cwd: %w", errs.ErrInvalidArgument)
	case in.ParentSessionID != parent.ID:
		return fmt.Errorf("create child under another parent: %w", errs.ErrInvalidArgument)
	case in.RootSessionID != Root(parent.ID, parent.RootSessionID):
		return fmt.Errorf("create child with root %q under root %q: %w", in.RootSessionID, Root(parent.ID, parent.RootSessionID), errs.ErrInvalidArgument)
	case !slices.Contains(providers, in.Provider):
		return fmt.Errorf("create child with provider %q: %w", in.Provider, errs.ErrInvalidArgument)
	case in.PermissionMode != "" && !contract.ValidPermissionMode(in.PermissionMode):
		return contract.ErrInvalidPermission
	case parent.RunningTurnID == "" || parent.InterruptPending:
		return contract.ErrNoRunningTurn
	}
	return nil
}

// ChildSettings is the settings row of a new child; an empty permission mode is default.
func ChildSettings(in *contract.ChildInput) contract.Settings {
	mode := in.PermissionMode
	if mode == "" {
		mode = contract.PermissionModeDefault
	}
	return contract.Settings{Model: in.Model, ReasoningEffort: in.ReasoningEffort, ServiceTier: in.ServiceTier, PermissionMode: mode}
}

// EntryTitle bounds a delegation entry title to MaxEntryTitle runes.
func EntryTitle(title string) string { return Preview(title, MaxEntryTitle) }

// ValidProvider reports whether provider is registered.
func ValidProvider(provider contract.Provider, registered []contract.Provider) bool {
	return provider != "" && slices.Contains(registered, provider)
}
