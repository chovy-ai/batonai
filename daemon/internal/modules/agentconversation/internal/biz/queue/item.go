// Package queue holds the submission rules and the queue state machine of one session: input
// validation and normalization, admission, dispatch, pause, the user's queue actions, send-now
// priority, system submissions and recovery. Storage and turn opening are behind the Store and
// Host interfaces.
package queue

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
)

// MaxReferenceLabel bounds a reference label in runes.
const MaxReferenceLabel = 256

// DecodeUserInput decodes and validates client input, which cannot submit system messages. Any
// failure is contract.ErrInvalidItem, except an unsupported permission mode
// (contract.ErrInvalidPermission).
func DecodeUserInput(text string) (contract.Input, error) {
	input, err := DecodeInput(text)
	if err == nil && input.Kind != "" {
		return input, fmt.Errorf("submit a system message from a client: %w", contract.ErrInvalidItem)
	}
	return input, err
}

// DecodeInput decodes and validates an Input: at most contract.MaxInputBytes of JSON, non-empty
// text or attachments, valid attachments, references and settings. Attachments is never nil.
func DecodeInput(text string) (contract.Input, error) {
	var input contract.Input
	if len(text) > contract.MaxInputBytes {
		return input, fmt.Errorf("submission exceeds %d bytes: %w", contract.MaxInputBytes, contract.ErrInvalidItem)
	}
	if err := json.Unmarshal([]byte(text), &input); err != nil {
		return input, fmt.Errorf("decode submission content: %w: %w", contract.ErrInvalidItem, err)
	}
	if strings.TrimSpace(input.Text) == "" && len(input.Attachments) == 0 {
		return input, fmt.Errorf("submission has no content: %w", contract.ErrInvalidItem)
	}
	if err := ValidateAttachments(input.Attachments); err != nil {
		return input, err
	}
	if err := ValidateReferences(&input); err != nil {
		return input, err
	}
	if input.Kind != "" && input.Kind != contract.MessageKindDelegation {
		return input, fmt.Errorf("submission kind %q: %w", input.Kind, contract.ErrInvalidItem)
	}
	if _, err := InputPatch(&input); err != nil {
		return input, err
	}
	if input.Attachments == nil {
		input.Attachments = []contract.Attachment{}
	}
	return input, nil
}

// ValidateAttachments allows at most contract.MaxAttachments attachments, each with a unique
// non-empty resource ID of at most contract.MaxRequestID bytes, a non-empty name and mime type and
// a size that is not negative. The resources themselves are checked when a turn downloads them.
func ValidateAttachments(attachments []contract.Attachment) error {
	if len(attachments) > contract.MaxAttachments {
		return fmt.Errorf("submission has more than %d attachments: %w", contract.MaxAttachments, contract.ErrInvalidItem)
	}
	ids := make(map[string]bool, len(attachments))
	for _, attachment := range attachments {
		if attachment.ResourceID == "" || len(attachment.ResourceID) > contract.MaxRequestID || ids[attachment.ResourceID] {
			return fmt.Errorf("submission repeats or omits a resource ID: %w", contract.ErrInvalidItem)
		}
		if strings.TrimSpace(attachment.Name) == "" || attachment.MimeType == "" || attachment.Size < 0 {
			return fmt.Errorf("attachment %q lacks a name, mime type or size: %w", attachment.ResourceID, contract.ErrInvalidItem)
		}
		ids[attachment.ResourceID] = true
	}
	return nil
}

// ValidateReferences enforces reference bounds: kind session, a non-empty ID of at most 128
// bytes, an offset inside Text, a label of at most MaxReferenceLabel runes and at most
// contract.MaxReferences distinct targets.
func ValidateReferences(item *contract.Input) error {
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
func CheckReferenceScope(item *contract.Input, fromChild bool, isChild func(id string) bool) error {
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

// InputPatch decodes the input's settings fields. A field absent from the JSON is not patched; a
// string patches it ("" restores the default). A non-string value fails with
// contract.ErrInvalidItem, an unsupported permission mode with contract.ErrInvalidPermission.
func InputPatch(item *contract.Input) (contract.SettingsPatch, error) {
	var patch contract.SettingsPatch
	for _, field := range []struct {
		raw   json.RawMessage
		value **string
	}{
		{item.Model, &patch.Model},
		{item.ReasoningEffort, &patch.ReasoningEffort},
		{item.Speed, &patch.Speed},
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

// EncodeInput marshals a decoded input; its SHA-256 is the submission fingerprint.
func EncodeInput(item *contract.Input) (json.RawMessage, error) {
	raw, err := json.Marshal(item)
	if err != nil {
		return nil, fmt.Errorf("encode submitted item: %w", err)
	}
	return raw, nil
}

// SystemInput encodes input from another module. Kind must be "" or
// contract.MessageKindDelegation and the result must pass DecodeInput; otherwise it fails with
// contract.ErrInvalidItem.
func SystemInput(in *contract.SendInput) (json.RawMessage, error) {
	if in == nil || (in.Kind != "" && in.Kind != contract.MessageKindDelegation) {
		return nil, fmt.Errorf("send input of an unknown kind: %w", contract.ErrInvalidItem)
	}
	attachments := in.Attachments
	if attachments == nil {
		attachments = []contract.Attachment{}
	}
	raw, err := json.Marshal(struct {
		Text           string                `json:"text"`
		Attachments    []contract.Attachment `json:"attachments"`
		Kind           string                `json:"kind,omitempty"`
		PermissionMode string                `json:"permission_mode,omitempty"`
	}{in.Text, attachments, in.Kind, in.PermissionMode})
	if err != nil {
		return nil, fmt.Errorf("encode session input: %w", err)
	}
	if _, err := DecodeInput(string(raw)); err != nil {
		return nil, err
	}
	return raw, nil
}

type queuedFields struct {
	Kind string `json:"kind"`
}

// IsSystem reports whether a stored input is a system (delegation) submission.
func IsSystem(raw string) bool {
	var item queuedFields
	return json.Unmarshal([]byte(raw), &item) == nil && item.Kind == contract.MessageKindDelegation
}

// CheckUserInput fails with contract.ErrInvalidItem unless a stored input is user input.
func CheckUserInput(raw string) error {
	var item queuedFields
	if err := json.Unmarshal([]byte(raw), &item); err != nil {
		return fmt.Errorf("decode queued item: %w: %w", contract.ErrInvalidItem, err)
	}
	if item.Kind != "" {
		return fmt.Errorf("queued item is a system message: %w", contract.ErrInvalidItem)
	}
	return nil
}

// Normalize rewrites the attachments of raw as a non-null list, keeping the key order and unknown
// fields of raw (stored events embed it).
func Normalize(raw json.RawMessage) (string, error) {
	var input contract.Input
	if err := json.Unmarshal(raw, &input); err != nil {
		return "", fmt.Errorf("decode queued input: %w: %w", contract.ErrInvalidItem, err)
	}
	attachments := input.Attachments
	if attachments == nil {
		attachments = []contract.Attachment{}
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return "", fmt.Errorf("decode queued fields: %w: %w", contract.ErrInvalidItem, err)
	}
	encoded, err := json.Marshal(attachments)
	if err != nil {
		return "", fmt.Errorf("encode queued attachments: %w", err)
	}
	fields["attachments"] = encoded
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
	if !seen["attachments"] {
		keys = append(keys, "attachments")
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
