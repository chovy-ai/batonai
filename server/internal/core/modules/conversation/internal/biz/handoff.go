package biz

import (
	"strings"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

const (
	// HistoryMessageLimit bounds handoff transcript length (ported from daemon turn/history.go, §7.6).
	HistoryMessageLimit = 20
	// HistoryTextLimit bounds each handoff message length in runes.
	HistoryTextLimit = 8000
)

// HistoryLine is one user or assistant message used to build recovery handoff context.
type HistoryLine struct {
	Seq  int64
	Role string // "user" or "assistant"
	Text string
}

// NativeRecord represents one native provider session row.
type NativeRecord struct {
	ID        string
	Provider  string
	Home      string
	NativeRef string
	Status    string
	Reason    string
}

// NativeChoice specifies whether to reuse or retire the active native session.
type NativeChoice struct {
	Keep    bool
	Retire  bool
	Reason  string
	Handoff bool
}

// ChooseNative decides whether a turn can reuse active or must open a fresh native session (§7.6).
func ChooseNative(active *NativeRecord, wantProvider, wantHome string) NativeChoice {
	if active == nil || active.Status == contract.NativeStatusRetired {
		return NativeChoice{
			Keep:    false,
			Retire:  false,
			Reason:  contract.NativeReasonInitial,
			Handoff: active != nil,
		}
	}
	if active.Provider != wantProvider || active.Home != wantHome {
		return NativeChoice{
			Keep:    false,
			Retire:  true,
			Reason:  contract.NativeReasonConfigChange,
			Handoff: true,
		}
	}
	return NativeChoice{Keep: true}
}

// StaleAfterRestart reports whether a pending native session without a native_ref must be retired
// after an executor crash/restart (§7.6).
func StaleAfterRestart(ns *NativeRecord) bool {
	return ns != nil && ns.Status == contract.NativeStatusPending && ns.NativeRef == ""
}

// LostOn reports whether a failure code indicates the provider rejected resuming its native session.
func LostOn(errorCode int64) bool {
	return errorCode == contract.CodeResumeRejected
}

// BuildHandoffContext formats up to HistoryMessageLimit recent turns into a compact continuation prompt (§7.6).
func BuildHandoffContext(lines []HistoryLine) string {
	if len(lines) == 0 {
		return ""
	}
	omitted := false
	if len(lines) > HistoryMessageLimit {
		lines = lines[len(lines)-HistoryMessageLimit:]
		omitted = true
	}
	var b strings.Builder
	b.WriteString("Previous conversation handoff (generated after native session recovery):\n")
	if omitted {
		b.WriteString("[Earlier messages omitted]\n")
	}
	for _, line := range lines {
		text := truncateRunes(strings.TrimSpace(line.Text), HistoryTextLimit)
		if text == "" {
			continue
		}
		b.WriteString("\n[")
		b.WriteString(line.Role)
		b.WriteString("]\n")
		b.WriteString(text)
		b.WriteString("\n")
	}
	return b.String()
}

func truncateRunes(s string, maxRunes int) string {
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return string(runes[:maxRunes]) + "\n[truncated]"
}
