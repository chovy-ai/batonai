package session

import (
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Summary holds the summary columns UpdateConversation and MarkCompletionRead change.
type Summary struct {
	Main              bool
	Title             string
	TitleState        string
	Pinned            bool
	Archived          bool
	CompletedTurnID   string
	CompletionSeq     int64
	ReadCompletionSeq int64
}

// PatchResult is the applied patch: Event holds only the fields that really changed (nil when
// none did), Unarchived reports a root that left the archive, so its held queues need a refill.
type PatchResult struct {
	Event      *contract.ConversationPatch
	Unarchived bool
}

// ApplyPatch applies a rename, pin or archive to a main session. A child fails with
// contract.ErrDelegationDeleteNotAllowed. A title always becomes manual, even when unchanged.
// Archiving clears pinned; pinning an archived session fails with errs.ErrInvalidArgument.
func ApplyPatch(s *Summary, patch contract.ConversationPatch) (PatchResult, error) {
	if !s.Main {
		return PatchResult{}, contract.ErrDelegationDeleteNotAllowed
	}
	archived := s.Archived
	if patch.Archived != nil {
		archived = *patch.Archived
	}
	if patch.Pinned != nil && *patch.Pinned && archived {
		return PatchResult{}, fmt.Errorf("pin an archived conversation: %w", errs.ErrInvalidArgument)
	}
	var applied contract.ConversationPatch
	changed := false
	if patch.Title != nil {
		s.TitleState = contract.TitleManual
		if *patch.Title != s.Title {
			s.Title = *patch.Title
			applied.Title, changed = new(s.Title), true
		}
	}
	var out PatchResult
	if patch.Archived != nil && *patch.Archived != s.Archived {
		s.Archived = *patch.Archived
		applied.Archived, changed = new(s.Archived), true
		out.Unarchived = !s.Archived
		if s.Archived && s.Pinned {
			s.Pinned = false
			applied.Pinned = new(false)
		}
	}
	if patch.Pinned != nil && *patch.Pinned != s.Pinned {
		s.Pinned = *patch.Pinned
		applied.Pinned, changed = new(s.Pinned), true
	}
	if changed {
		out.Event = &applied
	}
	return out, nil
}

// CompletionEvent is the stored event a read mark points at; nil when it no longer exists.
type CompletionEvent struct {
	Seq     int64
	TurnID  string
	Type    string
	Payload json.RawMessage
}

// MarkRead advances read_completion_seq to shown.Seq when shown is the session's completion
// (completed_turn_id at completion_seq) or points at an earlier completed turn.completed event; it
// reports whether the mark moved. The session's own completion needs no event, which the purge
// may have removed. Any other position fails with errs.ErrInvalidArgument. A child fails with
// contract.ErrDelegationDeleteNotAllowed.
func MarkRead(s *Summary, shown contract.CompletionPosition, event *CompletionEvent) (bool, error) {
	if !s.Main {
		return false, contract.ErrDelegationDeleteNotAllowed
	}
	if shown.TurnID == "" || shown.Seq <= 0 || shown.Seq > s.CompletionSeq {
		return false, errs.ErrInvalidArgument
	}
	if shown.Seq != s.CompletionSeq || shown.TurnID != s.CompletedTurnID {
		if err := checkCompletionEvent(shown, event); err != nil {
			return false, err
		}
	}
	if shown.Seq <= s.ReadCompletionSeq {
		return false, nil
	}
	s.ReadCompletionSeq = shown.Seq
	return true, nil
}

// checkCompletionEvent accepts an event at shown that completed its turn.
func checkCompletionEvent(shown contract.CompletionPosition, event *CompletionEvent) error {
	if event == nil || event.Seq != shown.Seq || event.TurnID != shown.TurnID || event.Type != contract.EventTurnCompleted {
		return errs.ErrInvalidArgument
	}
	var turn contract.Turn
	if err := json.Unmarshal(event.Payload, &turn); err != nil {
		return fmt.Errorf("decode conversation completion: %w", err)
	}
	if turn.Status != contract.TurnCompleted {
		return errs.ErrInvalidArgument
	}
	return nil
}
