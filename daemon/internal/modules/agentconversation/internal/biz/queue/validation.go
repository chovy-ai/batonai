package queue

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// DecodeUserItem decodes input from a client, which cannot submit wake messages.
func DecodeUserItem(text string) (contract.SubmitItem, error) {
	item, err := decodeItem(text)
	if err == nil && (item.Kind != "" || item.ChildConversationID != "") {
		return item, contract.ErrInvalidItem // only the daemon submits wake messages
	}
	return item, err
}

func decodeItem(text string) (contract.SubmitItem, error) {
	var item contract.SubmitItem
	if len(text) > maxItemSize {
		return item, fmt.Errorf("submission exceeds %d bytes: %w", maxItemSize, contract.ErrInvalidItem)
	}
	if err := json.Unmarshal([]byte(text), &item); err != nil {
		return item, fmt.Errorf("decode submission content: %w: %w", contract.ErrInvalidItem, err)
	}
	if len(item.Files) > maxFiles || (strings.TrimSpace(item.Text) == "" && len(item.Files) == 0 && len(item.Paths) == 0) {
		return item, contract.ErrInvalidItem
	}
	ids := make(map[string]bool, len(item.Files))
	for _, file := range item.Files {
		if file.ID == "" || ids[file.ID] {
			return item, contract.ErrInvalidItem
		}
		ids[file.ID] = true
	}
	for _, path := range item.Paths {
		if !filepath.IsAbs(path.Path) || (path.Kind != "file" && path.Kind != "directory") {
			return item, contract.ErrInvalidItem
		}
	}
	if err := conversation.ValidateReferences(&item); err != nil {
		return item, fmt.Errorf("validate submission references: %w", err)
	}
	if _, err := itemPatch(&item); err != nil {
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

func itemPatch(item *contract.SubmitItem) (contract.SettingsPatch, error) {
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
	if _, err := conversation.MergeSettings(contract.Settings{PermissionMode: contract.PermissionModeDefault}, patch); err != nil {
		return patch, fmt.Errorf("validate submission settings: %w", err)
	}
	return patch, nil
}
