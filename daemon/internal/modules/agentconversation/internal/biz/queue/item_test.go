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
	item, err := DecodeUserItem(`{"text":"hi"}`)
	if err != nil || item.Files == nil || item.Paths == nil {
		t.Fatalf("DecodeUserItem = %+v, %v", item, err)
	}
	files := make([]string, contract.MaxItemFiles+1)
	for i := range files {
		files[i] = `{"file_id":"f` + string(rune('a'+i)) + `"}`
	}
	for name, text := range map[string]string{
		"too large":       `{"text":"` + strings.Repeat("x", contract.MaxItemBytes) + `"}`,
		"not json":        `{`,
		"empty":           `{"text":"  "}`,
		"too many files":  `{"files":[` + strings.Join(files, ",") + `]}`,
		"duplicate file":  `{"files":[{"file_id":"a"},{"file_id":"a"}]}`,
		"empty file id":   `{"files":[{"file_id":""}]}`,
		"relative path":   `{"paths":[{"path":"rel","kind":"file"}]}`,
		"path kind":       `{"paths":[{"path":"/abs","kind":"link"}]}`,
		"system kind":     `{"text":"wake","kind":"delegation"}`,
		"unknown kind":    `{"text":"x","kind":"other"}`,
		"model not text":  `{"text":"x","model":1}`,
		"reference kind":  `{"text":"see","references":[{"kind":"file","id":"a","offset":0}]}`,
		"reference range": `{"text":"see","references":[{"kind":"session","id":"a","offset":3}]}`,
	} {
		if _, err := DecodeUserItem(text); !errors.Is(err, contract.ErrInvalidItem) {
			t.Errorf("%s error = %v", name, err)
		}
	}
	if _, err := DecodeUserItem(`{"text":"x","permission_mode":"bypass"}`); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("permission error = %v", err)
	}
	if item, err := DecodeUserItem(`{"paths":[{"path":"/abs","kind":"directory"}],"model":null}`); err != nil || item.Paths[0].Kind != "directory" {
		t.Fatalf("paths only = %+v, %v", item, err)
	}
}

func TestValidateReferences(t *testing.T) {
	t.Parallel()
	refs := make([]contract.Reference, 0, 6)
	for _, id := range []string{"a", "b", "c", "d", "e", "e"} {
		refs = append(refs, contract.Reference{Kind: "session", ID: id, Offset: 0})
	}
	item := contract.SubmitItem{Text: "mention", References: refs}
	if err := ValidateReferences(&item); err != nil {
		t.Fatalf("five distinct targets: %v", err)
	}
	item.References = append(item.References, contract.Reference{Kind: "session", ID: "f"})
	if err := ValidateReferences(&item); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("six targets error = %v", err)
	}
	long := contract.SubmitItem{Text: "x", References: []contract.Reference{{Kind: "session", ID: "a", Label: strings.Repeat("l", MaxReferenceLabel+1)}}}
	if err := ValidateReferences(&long); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("long label error = %v", err)
	}
}

func TestCheckReferenceScope(t *testing.T) {
	t.Parallel()
	item := contract.SubmitItem{Text: "x", References: []contract.Reference{{Kind: "session", ID: "child"}}}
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
	if err := CheckReferenceScope(&contract.SubmitItem{}, true, isChild); err != nil {
		t.Fatalf("no references: %v", err)
	}
}

func TestItemPatchDistinguishesAbsentFromEmpty(t *testing.T) {
	t.Parallel()
	item, err := DecodeUserItem(`{"text":"x","model":"","reasoning_effort":"high"}`)
	if err != nil {
		t.Fatal(err)
	}
	patch, err := ItemPatch(&item)
	if err != nil || patch.Model == nil || *patch.Model != "" || *patch.ReasoningEffort != "high" || patch.ServiceTier != nil {
		t.Fatalf("patch = %+v, %v", patch, err)
	}
}

func TestNormalizeKeepsKeyOrderAndUnknownFields(t *testing.T) {
	t.Parallel()
	raw := json.RawMessage(`{"z":1,"text":"hi","files":[{"file_id":"f"}],"mentions":{"a":[1]}}`)
	got, err := Normalize(raw, []contract.FileRef{{ID: "f", Name: "a.png", MimeType: "image/png", Size: 3}})
	if err != nil {
		t.Fatal(err)
	}
	want := `{"z":1,"text":"hi","files":[{"file_id":"f","name":"a.png","mime_type":"image/png","size":3}],"mentions":{"a":[1]},"paths":[]}`
	if got != want {
		t.Fatalf("Normalize = %s\nwant %s", got, want)
	}
}

func TestSystemItem(t *testing.T) {
	t.Parallel()
	raw, err := SystemItem(&contract.SendInput{Text: "wake", Kind: contract.MessageKindDelegation, PermissionMode: "auto"})
	if err != nil || !IsSystem(string(raw)) {
		t.Fatalf("SystemItem = %s, %v", raw, err)
	}
	if err := CheckUserItem(string(raw)); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("system item as user error = %v", err)
	}
	for name, in := range map[string]*contract.SendInput{
		"nil":     nil,
		"kind":    {Text: "x", Kind: "other"},
		"empty":   {},
		"invalid": {Text: "x", PermissionMode: "bypass"},
	} {
		if _, err := SystemItem(in); err == nil {
			t.Errorf("%s: want an error", name)
		}
	}
	user, err := SystemItem(&contract.SendInput{Text: "task"})
	if err != nil {
		t.Fatal(err)
	}
	if IsSystem(string(user)) || CheckUserItem(string(user)) != nil {
		t.Fatal("an empty kind is user input")
	}
}
