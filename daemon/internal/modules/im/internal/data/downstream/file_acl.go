package downstream

import (
	"context"
	"fmt"
	"io"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	bizbridge "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bridge"
)

// FileACL adapts infra/filestore to biz/bridge.FileGateway.
type FileACL struct {
	files filestore.Service
}

var _ bizbridge.FileGateway = (*FileACL)(nil)

// NewFileACL constructs a FileACL.
func NewFileACL(files filestore.Service) *FileACL {
	return &FileACL{files: files}
}

// Put stores an inbound IM attachment stream in filestore and returns its SessionFileRef.
func (f *FileACL) Put(ctx context.Context, body io.Reader, name, mimeType string, maxBytes int64) (bizbridge.SessionFileRef, error) {
	stored, err := f.files.Put(ctx, filestore.PutInput{
		Body:     body,
		Name:     name,
		MimeType: mimeType,
		MaxBytes: maxBytes,
	})
	if err != nil {
		return bizbridge.SessionFileRef{}, fmt.Errorf("store im attachment: %w", err)
	}
	return bizbridge.SessionFileRef{
		FileID:   stored.ID,
		Name:     stored.Name,
		MimeType: stored.MimeType,
		Size:     stored.Size,
	}, nil
}
