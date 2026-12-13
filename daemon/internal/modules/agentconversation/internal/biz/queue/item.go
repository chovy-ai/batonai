// Package queue holds the submission rules and the queue state machine of one session: item
// validation and normalization, admission, dispatch, pause, the user's queue actions, send-now
// priority, system submissions and recovery. Storage, file retention and turn opening are behind
// the Store and Host interfaces.
package queue

import (
	"bytes"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
)

// MaxReferenceLabel bounds a reference label in runes.
const MaxReferenceLabel = 256

// DecodeUserItem decodes and validates client input, which cannot submit system messages. Any
// failure is contract.ErrInvalidItem, except an unsupported permission mode
// (contract.ErrInvalidPermission).
func DecodeUserItem(text string) (contract.SubmitItem, error) {
	item, err := DecodeItem(text)
	if err == nil && item.Kind != "" {
		return item, fmt.Errorf("submit a system message from a client: %w", contract.ErrInvalidItem)
	}
	return item, err
}

// DecodeItem decodes and validates a SubmitItem: at most contract.MaxItemBytes of JSON, at most
// contract.MaxItemFiles files with unique IDs, non-empty text, files or paths, absolute paths of
// kind file or directory, valid references and settings. Files and paths are never nil.
func DecodeItem(text string) (contract.SubmitItem, error) {
	var item contract.SubmitItem
	if len(text) > contract.MaxItemBytes {
		return item, fmt.Errorf("submission exceeds %d bytes: %w", contract.MaxItemBytes, contract.ErrInvalidItem)
	}
	if err := json.Unmarshal([]byte(text), &item); err != nil {
		return item, fmt.Errorf("decode submission content: %w: %w", contract.ErrInvalidItem, err)
	}
	if len(item.Files) > contract.MaxItemFiles || (strings.TrimSpace(item.Text) == "" && len(item.Files) == 0 && len(item.Paths) == 0) {
		return item, fmt.Errorf("submission has no content or too many files: %w", contract.ErrInvalidItem)
	}
	ids := make(map[string]bool, len(item.Files))
	for _, file := range item.Files {
		if file.ID == "" || ids[file.ID] {
			return item, fmt.Errorf("submission repeats or omits a file ID: %w", contract.ErrInvalidItem)
		}
		ids[file.ID] = true
	}
	for _, path := range item.Paths {
		if !filepath.IsAbs(path.Path) || (path.Kind != contract.PathFile && path.Kind != contract.PathDirectory) {
			return item, fmt.Errorf("submission path %q is not an absolute file or directory: %w", path.Path, contract.ErrInvalidItem)
		}
	}
	if err := ValidateReferences(&item); err != nil {
		return item, err
	}
	if item.Kind != "" && item.Kind != contract.MessageKindDelegation {
		return item, fmt.Errorf("submission kind %q: %w", item.Kind, contract.ErrInvalidItem)
	}
	if _, err := ItemPatch(&item); err != nil {
		return item, err
	}
	if item.Files == nil {
		item.Files = []contract.FileRef{}
	}
	if item.Paths == nil {
		item.Paths = []contract.PathRef{}
	}
	return item, nil
}

// ValidateReferences enforces reference bounds: kind session, a non-empty ID of at most 128
// bytes, an offset inside Text, a label of at most MaxReferenceLabel runes and at most
// contract.MaxReferences distinct targets.
func ValidateReferences(item *contract.SubmitItem) error {
	targets := make(map[string]bool)
	for _, reference := range item.References {
		if reference.Kind != contract.ReferenceSession || reference.ID == "" || len(reference.ID) > contract.MaxRequestID ||
			reference.Offset < 0 || reference.Offset >= len(item.Text) || utf8.RuneCountInString(reference.Label) > MaxReferenceLabel {
			return fmt.Errorf("invalid conversation reference %q: %w", reference.ID, contract.ErrInvalidItem)
		}
		targets[reference.ID] = true
	}
	if len(targets) > contract.MaxReferences {
		return fmt.Errorf("at most %d distinct conversation references: %w", contract.MaxReferences, contract.ErrInvalidItem)
	}
	return nil
}

// CheckReferenceScope allows references only from a main session to other main sessions (P28):
// a child carrying references, or a reference to a child, fails with contract.ErrInvalidItem.
// isChild reports whether a referenced ID is an existing child session.
func CheckReferenceScope(item *contract.SubmitItem, fromChild bool, isChild func(id string) bool) error {
	if len(item.References) == 0 {
		return nil
	}
	if fromChild {
		return fmt.Errorf("a delegated conversation cannot reference conversations: %w", contract.ErrInvalidItem)
	}
	for _, reference := range item.References {
		if isChild(reference.ID) {
			return fmt.Errorf("reference to delegated conversation %q: %w", reference.ID, contract.ErrInvalidItem)
		}
	}
	return nil
}

// ItemPatch decodes the item's settings fields. A field absent from the JSON is not patched; a
// string patches it ("" restores the default). A non-string value fails with
// contract.ErrInvalidItem, an unsupported permission mode with contract.ErrInvalidPermission.
func ItemPatch(item *contract.SubmitItem) (contract.SettingsPatch, error) {
	var patch contract.SettingsPatch
	for _, field := range []struct {
		raw   json.RawMessage
		value **string
	}{
		{item.Model, &patch.Model},
		{item.ReasoningEffort, &patch.ReasoningEffort},
		{item.ServiceTier, &patch.ServiceTier},
		{item.PermissionMode, &patch.PermissionMode},
	} {
		if field.raw == nil {
			continue
		}
		var value string
		if err := json.Unmarshal(field.raw, &value); err != nil {
			return patch, fmt.Errorf("decode submission setting: %w: %w", contract.ErrInvalidItem, err)
		}
		*field.value = new(value)
	}
	if _, err := session.MergeSettings(session.DefaultSettings(), patch); err != nil {
		return patch, fmt.Errorf("validate submission settings: %w", err)
	}
	return patch, nil
}

// EncodeItem marshals a decoded item; its SHA-256 is the submission fingerprint.
func EncodeItem(item *contract.SubmitItem) (json.RawMessage, error) {
	raw, err := json.Marshal(item)
	if err != nil {
		return nil, fmt.Errorf("encode submitted item: %w", err)
	}
	return raw, nil
}

// SystemItem encodes input from another module. Kind must be "" or contract.MessageKindDelegation
// and the result must pass DecodeItem; otherwise it fails with contract.ErrInvalidItem.
func SystemItem(in *contract.SendInput) (json.RawMessage, error) {
	if in == nil || (in.Kind != "" && in.Kind != contract.MessageKindDelegation) {
		return nil, fmt.Errorf("send input of an unknown kind: %w", contract.ErrInvalidItem)
	}
	raw, err := json.Marshal(struct {
		Text           string             `json:"text"`
		Files          []contract.FileRef `json:"files"`
		Paths          []contract.PathRef `json:"paths"`
		Kind           string             `json:"kind,omitempty"`
		PermissionMode string             `json:"permission_mode,omitempty"`
	}{in.Text, in.Files, in.Paths, in.Kind, in.PermissionMode})
	if err != nil {
		return nil, fmt.Errorf("encode session input: %w", err)
	}
	if _, err := DecodeItem(string(raw)); err != nil {
		return nil, err
	}
	return raw, nil
}

type queuedFields struct {
	Kind string `json:"kind"`
}

// IsSystem reports whether a stored item is a system (delegation) submission.
func IsSystem(raw string) bool {
	var item queuedFields
	return json.Unmarshal([]byte(raw), &item) == nil && item.Kind == contract.MessageKindDelegation
}

// CheckUserItem fails with contract.ErrInvalidItem unless a stored item is user input.
func CheckUserItem(raw string) error {
	var item queuedFields
	if err := json.Unmarshal([]byte(raw), &item); err != nil {
		return fmt.Errorf("decode queued item: %w: %w", contract.ErrInvalidItem, err)
	}
	if item.Kind != "" {
		return fmt.Errorf("queued item is a system message: %w", contract.ErrInvalidItem)
	}
	return nil
}

// Normalize rewrites the files and paths of raw with the retained file references and
// non-null paths, keeping the key order and unknown fields of raw (stored events embed it).
func Normalize(raw json.RawMessage, files []contract.FileRef) (string, error) {
	var item contract.SubmitItem
	if err := json.Unmarshal(raw, &item); err != nil {
		return "", fmt.Errorf("decode queued input: %w: %w", contract.ErrInvalidItem, err)
	}
	if files == nil {
		files = []contract.FileRef{}
	}
	paths := item.Paths
	if paths == nil {
		paths = []contract.PathRef{}
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return "", fmt.Errorf("decode queued fields: %w: %w", contract.ErrInvalidItem, err)
	}
	encodedFiles, err := json.Marshal(files)
	if err != nil {
		return "", fmt.Errorf("encode queued files: %w", err)
	}
	encodedPaths, err := json.Marshal(paths)
	if err != nil {
		return "", fmt.Errorf("encode queued paths: %w", err)
	}
	fields["files"], fields["paths"] = encodedFiles, encodedPaths
	return encodeFields(raw, fields)
}

func encodeFields(raw json.RawMessage, fields map[string]json.RawMessage) (string, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	if _, err := decoder.Token(); err != nil {
		return "", fmt.Errorf("read queued object: %w", err)
	}
	keys := []string{}
	seen := map[string]bool{}
	for decoder.More() {
		token, err := decoder.Token()
		if err != nil {
			return "", fmt.Errorf("read queued key: %w", err)
		}
		key, ok := token.(string)
		if !ok {
			return "", fmt.Errorf("queued object key is not a string: %w", contract.ErrInvalidItem)
		}
		var value json.RawMessage
		if err := decoder.Decode(&value); err != nil {
			return "", fmt.Errorf("read queued value: %w", err)
		}
		if !seen[key] {
			keys = append(keys, key)
			seen[key] = true
		}
	}
	for _, key := range []string{"files", "paths"} {
		if !seen[key] {
			keys = append(keys, key)
		}
	}
	var out bytes.Buffer
	out.WriteByte('{')
	for i, key := range keys {
		if i > 0 {
			out.WriteByte(',')
		}
		name, err := json.Marshal(key)
		if err != nil {
			return "", fmt.Errorf("encode queued key: %w", err)
		}
		out.Write(name)
		out.WriteByte(':')
		out.Write(fields[key])
	}
	out.WriteByte('}')
	return out.String(), nil
}
