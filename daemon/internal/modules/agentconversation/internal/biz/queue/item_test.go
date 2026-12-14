package queue

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestDecodeUserItem(t *testing.T) {
	t.Parallel()
	item, err := DecodeUserInput(`{"text":"hi"}`)
	if err != nil || item.Attachments == nil {
		t.Fatalf("DecodeUserInput = %+v, %v", item, err)
	}
	attachments := make([]string, contract.MaxAttachments+1)
	for i := range attachments {
		attachments[i] = `{"resource_id":"r` + string(rune('a'+i)) + `","name":"a","mime_type":"text/plain","size":1}`
	}
	for name, text := range map[string]string{
		"too large":            `{"text":"` + strings.Repeat("x", contract.MaxInputBytes) + `"}`,
		"not json":             `{`,
		"empty":                `{"text":"  "}`,
		"too many attachments": `{"attachments":[` + strings.Join(attachments, ",") + `]}`,
		"duplicate attachment": `{"attachments":[` + attachments[0] + `,` + attachments[0] + `]}`,
		"empty resource id":    `{"attachments":[{"resource_id":"","name":"a","mime_type":"text/plain","size":1}]}`,
		"blank name":           `{"attachments":[{"resource_id":"r","name":" ","mime_type":"text/plain","size":1}]}`,
		"no mime type":         `{"attachments":[{"resource_id":"r","name":"a","mime_type":"","size":1}]}`,
		"negative size":        `{"attachments":[{"resource_id":"r","name":"a","mime_type":"text/plain","size":-1}]}`,
		"system kind":          `{"text":"wake","kind":"delegation"}`,
		"unknown kind":         `{"text":"x","kind":"other"}`,
		"model not text":       `{"text":"x","model":1}`,
		"reference kind":       `{"text":"see","references":[{"kind":"file","id":"a","offset":0}]}`,
		"reference range":      `{"text":"see","references":[{"kind":"session","id":"a","offset":3}]}`,
	} {
		if _, err := DecodeUserInput(text); !errors.Is(err, contract.ErrInvalidItem) {
			t.Errorf("%s error = %v", name, err)
		}
	}
	if _, err := DecodeUserInput(`{"text":"x","permission_mode":"bypass"}`); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("permission error = %v", err)
	}
	if item, err := DecodeUserInput(`{"attachments":[` + attachments[0] + `],"model":null}`); err != nil || item.Attachments[0].ResourceID != "ra" {
		t.Fatalf("attachments only = %+v, %v", item, err)
	}
}

func TestValidateReferences(t *testing.T) {
	t.Parallel()
	refs := make([]contract.Reference, 0, 6)
	for _, id := range []string{"a", "b", "c", "d", "e", "e"} {
		refs = append(refs, contract.Reference{Kind: "session", ID: id, Offset: 0})
	}
	item := contract.Input{Text: "mention", References: refs}
	if err := ValidateReferences(&item); err != nil {
		t.Fatalf("five distinct targets: %v", err)
	}
	item.References = append(item.References, contract.Reference{Kind: "session", ID: "f"})
	if err := ValidateReferences(&item); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("six targets error = %v", err)
	}
	long := contract.Input{Text: "x", References: []contract.Reference{{Kind: "session", ID: "a", Label: strings.Repeat("l", MaxReferenceLabel+1)}}}
	if err := ValidateReferences(&long); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("long label error = %v", err)
	}
}

func TestCheckReferenceScope(t *testing.T) {
	t.Parallel()
	item := contract.Input{Text: "x", References: []contract.Reference{{Kind: "session", ID: "child"}}}
	isChild := func(id string) bool { return id == "child" }
	if err := CheckReferenceScope(&item, false, isChild); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("reference to a child error = %v", err)
	}
	item.References[0].ID = "main"
	if err := CheckReferenceScope(&item, true, isChild); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("reference from a child error = %v", err)
	}
	if err := CheckReferenceScope(&item, false, isChild); err != nil {
		t.Fatalf("main to main: %v", err)
	}
	if err := CheckReferenceScope(&contract.Input{}, true, isChild); err != nil {
		t.Fatalf("no references: %v", err)
	}
}

func TestItemPatchDistinguishesAbsentFromEmpty(t *testing.T) {
	t.Parallel()
	item, err := DecodeUserInput(`{"text":"x","model":"","reasoning_effort":"high"}`)
	if err != nil {
		t.Fatal(err)
	}
	patch, err := InputPatch(&item)
	if err != nil || patch.Model == nil || *patch.Model != "" || *patch.ReasoningEffort != "high" || patch.Speed != nil {
		t.Fatalf("patch = %+v, %v", patch, err)
	}
}

func TestNormalizeKeepsKeyOrderAndUnknownFields(t *testing.T) {
	t.Parallel()
	raw := json.RawMessage(`{"z":1,"text":"hi","mentions":{"a":[1]}}`)
	got, err := Normalize(raw)
	if err != nil {
		t.Fatal(err)
	}
	want := `{"z":1,"text":"hi","mentions":{"a":[1]},"attachments":[]}`
	if got != want {
		t.Fatalf("Normalize = %s\nwant %s", got, want)
	}
	attached := `{"text":"hi","attachments":[{"resource_id":"r","name":"a.png","mime_type":"image/png","size":3}]}`
	if got, err := Normalize(json.RawMessage(attached)); err != nil || got != attached {
		t.Fatalf("Normalize with attachments = %s, %v", got, err)
	}
}

func TestSystemItem(t *testing.T) {
	t.Parallel()
	raw, err := SystemInput(&contract.SendInput{Text: "wake", Kind: contract.MessageKindDelegation, PermissionMode: "auto"})
	if err != nil || !IsSystem(string(raw)) {
		t.Fatalf("SystemInput = %s, %v", raw, err)
	}
	if err := CheckUserInput(string(raw)); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("system item as user error = %v", err)
	}
	for name, in := range map[string]*contract.SendInput{
		"nil":     nil,
		"kind":    {Text: "x", Kind: "other"},
		"empty":   {},
		"invalid": {Text: "x", PermissionMode: "bypass"},
	} {
		if _, err := SystemInput(in); err == nil {
			t.Errorf("%s: want an error", name)
		}
	}
	user, err := SystemInput(&contract.SendInput{Text: "task"})
	if err != nil {
		t.Fatal(err)
	}
	if IsSystem(string(user)) || CheckUserInput(string(user)) != nil {
		t.Fatal("an empty kind is user input")
	}
}
