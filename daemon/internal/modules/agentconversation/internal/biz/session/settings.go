// Package session holds the pure rules of a session row: settings merge and diff, titles,
// request receipts, the summary patch (rename, pin, archive), read marks and the session tree.
// Nothing here reads storage or calls a provider.
package session

import (
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// DefaultSettings is the starting point of every new session's settings.
func DefaultSettings() contract.Settings {
	return contract.Settings{PermissionMode: contract.PermissionModeDefault}
}

// MergeSettings applies patch onto prefs; an unsupported permission mode fails with
// contract.ErrInvalidPermission.
func MergeSettings(prefs contract.Settings, patch contract.SettingsPatch) (contract.Settings, error) {
	updated, valid := prefs.WithPatch(patch)
	if !valid {
		return contract.Settings{}, contract.ErrInvalidPermission
	}
	return updated, nil
}

// SettingsChanges lists the fields that differ between prev and next by wire name.
func SettingsChanges(prev, next contract.Settings) map[string]string {
	changes := map[string]string{}
	if next.Model != prev.Model {
		changes["model"] = next.Model
	}
	if next.ReasoningEffort != prev.ReasoningEffort {
		changes["reasoning_effort"] = next.ReasoningEffort
	}
	if next.ServiceTier != prev.ServiceTier {
		changes["service_tier"] = next.ServiceTier
	}
	if next.PermissionMode != prev.PermissionMode {
		changes["permission_mode"] = string(next.PermissionMode)
	}
	return changes
}

// SettingsEvent is the conversation.updated payload of a settings change.
type SettingsEvent struct {
	Settings map[string]string `json:"settings"`
}

// SettingsUpdate merges patch onto prefs and returns the result and the conversation.updated
// payload, which is nil when nothing changed.
func SettingsUpdate(prefs contract.Settings, patch contract.SettingsPatch) (contract.Settings, *SettingsEvent, error) {
	next, err := MergeSettings(prefs, patch)
	if err != nil {
		return contract.Settings{}, nil, err
	}
	changes := SettingsChanges(prefs, next)
	if len(changes) == 0 {
		return next, nil, nil
	}
	return next, &SettingsEvent{Settings: changes}, nil
}

// EncodeJSON marshals value as compact JSON text.
func EncodeJSON(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("encode conversation JSON: %w", err)
	}
	return string(data), nil
}
