package agentrunimpl

import (
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func resumeText(interactions []agentrun.SessionInteraction) string {
	var text strings.Builder
	for i := range interactions {
		interaction := &interactions[i]
		switch interaction.Kind {
		case agentrun.InteractionApproval:
			fmt.Fprintf(&text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n", interaction.Request, interaction.Status, interaction.Answer)
		case agentrun.InteractionQuestion:
			fmt.Fprintf(&text, "The interrupted questions were %s. The user's response was %s.\n", interaction.Request, interaction.Answer)
		}
	}
	return text.String()
}
