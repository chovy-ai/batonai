package session

import (
	"errors"
	"reflect"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestMergeSettings(t *testing.T) {
	t.Parallel()
	prefs := contract.Settings{Model: "m1", ReasoningEffort: "high", PermissionMode: contract.PermissionModeAuto}
	got, err := MergeSettings(prefs, contract.SettingsPatch{Model: new(""), PermissionMode: new("")})
	if err != nil {
		t.Fatal(err)
	}
	want := contract.Settings{ReasoningEffort: "high", PermissionMode: contract.PermissionModeDefault}
	if got != want {
		t.Fatalf("MergeSettings = %+v, want %+v", got, want)
	}
	if _, err := MergeSettings(prefs, contract.SettingsPatch{PermissionMode: new("bypass")}); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("invalid mode error = %v", err)
	}
	if _, err := MergeSettings(contract.Settings{}, contract.SettingsPatch{}); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("empty stored mode error = %v", err)
	}
}

func TestSettingsUpdate(t *testing.T) {
	t.Parallel()
	prefs := DefaultSettings()
	next, event, err := SettingsUpdate(prefs, contract.SettingsPatch{Model: new("m2"), ServiceTier: new("fast"), ReasoningEffort: new("")})
	if err != nil {
		t.Fatal(err)
	}
	if next.Model != "m2" || next.ServiceTier != "fast" {
		t.Fatalf("next = %+v", next)
	}
	want := map[string]string{"model": "m2", "service_tier": "fast"}
	if event == nil || !reflect.DeepEqual(event.Settings, want) {
		t.Fatalf("event = %+v, want %v", event, want)
	}
	if _, event, err := SettingsUpdate(next, contract.SettingsPatch{Model: new("m2")}); err != nil || event != nil {
		t.Fatalf("unchanged update = %+v, %v", event, err)
	}
	_, event, err = SettingsUpdate(next, contract.SettingsPatch{PermissionMode: new("full_access")})
	if err != nil || event.Settings["permission_mode"] != "full_access" {
		t.Fatalf("permission update = %+v, %v", event, err)
	}
}
