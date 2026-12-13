package turn

import (
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// InputText is the provider text of a turn: the reference prefix, the user's text and then the
// provider-only context after a blank line.
func InputText(prefix, text, context string) string {
	out := prefix + text
	if context != "" {
		if out != "" {
			out += "\n\n"
		}
		out += context
	}
	return out
}

// Run is the per-turn model selection sent with each provider input.
type Run struct {
	Model           string
	ReasoningEffort string
	ServiceTier     string
}

// NeedsDefaults reports whether reset cleared a setting that is now empty, so the provider's
// default must be sent explicitly instead of the value the native session last used.
func NeedsDefaults(reset contract.SettingsPatch, prefs contract.Settings) bool {
	return (reset.Model != nil && prefs.Model == "") ||
		(reset.ReasoningEffort != nil && prefs.ReasoningEffort == "") ||
		(reset.ServiceTier != nil && prefs.ServiceTier == "")
}

// RestoreDefaults fills the settings cleared by reset from the provider's models: the default
// model, its default effort ("default" for Claude when the model has none) and its default
// service tier ("default" when the model has none). It fails with contract.ErrUnavailable when
// neither the selected model nor a default model is listed.
func RestoreDefaults(run Run, provider contract.Provider, reset contract.SettingsPatch, models []contract.Model) (Run, error) {
	var selected *contract.Model
	for i := range models {
		model := &models[i]
		if (run.Model == "" && model.Default) || (run.Model != "" && run.Model == model.ID) {
			selected = model
			break
		}
	}
	if selected == nil {
		return run, fmt.Errorf("find provider default model: %w", contract.ErrUnavailable)
	}
	if reset.Model != nil && run.Model == "" {
		run.Model = selected.ID
	}
	if reset.ReasoningEffort != nil && run.ReasoningEffort == "" {
		run.ReasoningEffort = selected.DefaultReasoningEffort
		if provider == contract.ProviderClaude && run.ReasoningEffort == "" {
			run.ReasoningEffort = "default"
		}
	}
	if reset.ServiceTier != nil && run.ServiceTier == "" {
		run.ServiceTier = selected.DefaultServiceTier
		if run.ServiceTier == "" {
			run.ServiceTier = "default"
		}
	}
	return run, nil
}
