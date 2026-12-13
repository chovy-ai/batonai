package session

import (
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// InitialTitleRunes bounds the initial title taken from the first message.
const InitialTitleRunes = 60

// Preview collapses whitespace and truncates text to at most limit runes.
func Preview(text string, limit int) string {
	text = strings.Join(strings.Fields(text), " ")
	for index := range text {
		if limit == 0 {
			return text[:index]
		}
		limit--
	}
	return text
}

// InitialTitle returns the title to set when turn 1 opens, and false when the session already
// has a title or title state (manual renames and children keep theirs).
func InitialTitle(title, titleState, text string) (string, bool) {
	if title != "" || titleState != contract.TitleNone {
		return "", false
	}
	return Preview(text, InitialTitleRunes), true
}

// TitleCheck is the state the title job reads before generating a title.
type TitleCheck struct {
	TitleState string
	Archived   bool
	Running    bool
	Queued     int
	Paused     bool
}

// TitleEligible reports whether automatic generation may replace the initial title: the state is
// initial, the session is not archived, no turn is running and the queue is empty or paused.
func TitleEligible(c TitleCheck) bool {
	return c.TitleState == contract.TitleInitial && !c.Archived && !c.Running && (c.Queued == 0 || c.Paused)
}

// GeneratedTitle returns the title state and title after generation. An empty result marks the
// title failed and keeps the initial title.
func GeneratedTitle(current, generated string) (state, title string) {
	if generated == "" {
		return contract.TitleFailed, current
	}
	return contract.TitleGenerated, generated
}
