package adapterkit

import (
	"encoding/base64"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// MaxImagesPerResult bounds the number of inline images exposed from one tool result.
const MaxImagesPerResult = 20

const maxImageBase64Bytes = 36_000_000

// DecodeImage turns inline provider data into an item carrying bytes outside JSON.
func DecodeImage(logger *slog.Logger, mimeType, encoded string) *agentrun.Item {
	switch mimeType {
	case "image/png", "image/jpeg", "image/webp", "image/gif":
	default:
		logger.Warn("discard inline image with unsupported MIME type", "mime_type", mimeType)
		return nil
	}
	if encoded == "" || len(encoded) > maxImageBase64Bytes {
		logger.Warn("discard inline image with invalid size", "mime_type", mimeType)
		return nil
	}
	data, err := base64.StdEncoding.Strict().DecodeString(encoded)
	if err != nil || len(data) == 0 {
		logger.Warn("discard inline image with invalid base64", "mime_type", mimeType, "error", err)
		return nil
	}
	return &agentrun.Item{Kind: agentrun.ItemImage, Status: agentrun.ItemCompleted, MimeType: mimeType, ImageData: data}
}

// EmitImages assigns each tool output image its own ID.
func EmitImages(emit Emit, ids idgen.Generator, logger *slog.Logger, images []*agentrun.Item) {
	for _, image := range images {
		id, err := ids.New()
		if err != nil {
			logger.Error("generate inline image item ID", "error", err)
			continue
		}
		image.ID = id.String()
		emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: image})
	}
}
