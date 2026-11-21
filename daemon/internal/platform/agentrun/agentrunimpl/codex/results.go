package codex

import (
	"encoding/json"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

func (c *codexConn) onGeneratedImage(native *codexItem, typ agentrun.EventType) {
	if typ != agentrun.EventItemCompleted || native.Status == "failed" {
		return
	}
	var encoded string
	if err := json.Unmarshal(native.Result, &encoded); err != nil {
		c.logger.Warn("discard malformed codex generated image", "error", err)
		return
	}
	image := adapter.DecodeImage(c.logger, "image/png", encoded)
	if image == nil {
		return
	}
	image.ID = c.itemID(native.ID)
	if image.ID != "" {
		c.emit(&agentrun.Event{Type: typ, Item: image})
	}
}

func codexToolBlocks(native *codexItem) json.RawMessage {
	if native.Type == "dynamicToolCall" {
		if blocks := codexJSON(native.Items); blocks != nil {
			return blocks
		}
		return codexJSON(native.LegacyItems)
	}
	var result struct {
		Content json.RawMessage `json:"content"`
	}
	if json.Unmarshal(native.Result, &result) == nil {
		return codexJSON(result.Content)
	}
	return nil
}

type codexToolBlock struct {
	Type           string `json:"type"`
	Text           string `json:"text"`
	MimeType       string `json:"mimeType"`
	Data           string `json:"data"`
	ImageURL       string `json:"image_url"`
	NativeImageURL string `json:"imageUrl"`
}

func codexToolOutput(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	var blocks []codexToolBlock
	if json.Unmarshal(raw, &blocks) == nil {
		var parts []string
		for _, b := range blocks {
			if b.Text != "" {
				parts = append(parts, b.Text)
			}
		}
		return strings.Join(parts, "\n")
	}
	var failure struct {
		Message string `json:"message"`
	}
	if json.Unmarshal(raw, &failure) == nil && failure.Message != "" {
		return failure.Message
	}
	return string(raw)
}

func (c *codexConn) toolImages(native *codexItem) []*agentrun.Item {
	var blocks []codexToolBlock
	if json.Unmarshal(codexToolBlocks(native), &blocks) != nil {
		return nil
	}
	var images []*agentrun.Item
	for _, b := range blocks {
		if len(images) >= adapter.MaxImagesPerResult {
			break
		}
		if image := c.toolImage(&b); image != nil {
			images = append(images, image)
		}
	}
	return images
}

func (c *codexConn) toolImage(block *codexToolBlock) *agentrun.Item {
	switch block.Type {
	case "image":
		return adapter.DecodeImage(c.logger, block.MimeType, block.Data)
	case "inputImage", "input_image":
		url := block.ImageURL
		if url == "" {
			url = block.NativeImageURL
		}
		header, data, ok := strings.Cut(url, ";base64,")
		if !ok || !strings.HasPrefix(header, "data:") {
			c.logger.Warn("discard codex tool image without inline base64")
			return nil
		}
		return adapter.DecodeImage(c.logger, strings.TrimPrefix(header, "data:"), data)
	default:
		return nil
	}
}
