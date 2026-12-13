// Package task defines delegation round records and derived task status logic.
package task

import (
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

// Round tracks one delegated round on a child session (assigned by parent or woken by a grandchild).
type Round struct {
	ChildSessionID       string
	Number               int64
	Origin               string // contract.OriginAssigned or contract.OriginWoken
	SubmissionID         string
	TurnID               string
	Cancelled            bool
	ContinueSubmissionID string
	WakeSubmissionID     string
	Reported             bool
}

// ActiveSubmissionID returns the submission currently governing this round (continuation if present).
func (r *Round) ActiveSubmissionID() string {
	if r.ContinueSubmissionID != "" {
		return r.ContinueSubmissionID
	}
	return r.SubmissionID
}

// MatchesSubmission reports whether submissionID opened or continued this round.
func (r *Round) MatchesSubmission(submissionID string) bool {
	return submissionID != "" && (submissionID == r.SubmissionID || submissionID == r.ContinueSubmissionID)
}

// NextRoundNumber returns the next sequential round number for a child (starting from 1).
func NextRoundNumber(rounds []Round) int64 {
	var maxNum int64
	for i := range rounds {
		if rounds[i].Number > maxNum {
			maxNum = rounds[i].Number
		}
	}
	return maxNum + 1
}

// AssignedRounds filters rounds to those with origin == assigned, preserving order.
func AssignedRounds(rounds []Round) []Round {
	var out []Round
	for i := range rounds {
		if rounds[i].Origin == contract.OriginAssigned {
			out = append(out, rounds[i])
		}
	}
	return out
}

// AssignedIndex returns the 1-based ordinal of roundNum among assigned rounds, or 0 if not assigned.
func AssignedIndex(rounds []Round, roundNum int64) int32 {
	var count int32
	for i := range rounds {
		if rounds[i].Origin != contract.OriginAssigned {
			continue
		}
		count++
		if rounds[i].Number == roundNum {
			return count
		}
	}
	return 0
}

// LatestAssigned returns the most recent assigned round, ignoring woken rounds.
func LatestAssigned(rounds []Round) (Round, bool) {
	for _, r := range slices.Backward(rounds) {
		if r.Origin == contract.OriginAssigned {
			return r, true
		}
	}
	return Round{}, false
}

// LatestRound returns the most recent round of any origin.
func LatestRound(rounds []Round) (Round, bool) {
	if len(rounds) == 0 {
		return Round{}, false
	}
	return rounds[len(rounds)-1], true
}

// IsCancelledTask reports whether a task's latest assigned round was cancelled by its parent
// and no newer assigned round has been sent.
func IsCancelledTask(rounds []Round) bool {
	latest, ok := LatestAssigned(rounds)
	return ok && latest.Cancelled
}

// TurnSnapshot describes the observed turn and queue state used to derive a round's status.
type TurnSnapshot struct {
	HasTurn    bool
	TurnStatus string // running, completed, interrupted, failed
	ReasonCode int32  // e.g. 202016 cancel, 202014 restart
	InQueue    bool   // active submission is still queued
}

// DeriveStatus derives a round's business status from its flags and conversation state.
func DeriveStatus(r *Round, snap TurnSnapshot) string {
	if r.Cancelled {
		return contract.Cancelled
	}
	if !snap.HasTurn {
		if snap.InQueue {
			return contract.Queued
		}
		return contract.Interrupted
	}
	switch snap.TurnStatus {
	case "running":
		return contract.Running
	case "completed":
		return contract.Completed
	case "failed":
		return contract.Failed
	case "interrupted":
		if snap.ReasonCode == 202016 {
			return contract.Cancelled
		}
		return contract.Interrupted
	default:
		return contract.Interrupted
	}
}

// IsTerminal reports whether a round status is finished and ready to report up (if not cancelled).
func IsTerminal(status string) bool {
	switch status {
	case contract.Completed, contract.Failed, contract.Interrupted, contract.Cancelled:
		return true
	default:
		return false
	}
}

// IsActive reports whether a task status counts as running/in-flight.
func IsActive(status string) bool {
	switch status {
	case contract.Queued, contract.Running, contract.WaitingApproval, contract.WaitingAnswer, contract.WaitingParent:
		return true
	default:
		return false
	}
}
