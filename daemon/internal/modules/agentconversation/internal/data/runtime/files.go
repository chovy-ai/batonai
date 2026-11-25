package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

// FileStore adapts infra/filestore for agentconversation attachment ownership.
type FileStore struct {
	files filestore.Service
}

var (
	_ queue.FileStore           = (*FileStore)(nil)
	_ conversation.FileReleaser = (*FileStore)(nil)
)

// NewFileStore constructs a FileStore backed by infra/filestore.
func NewFileStore(files filestore.Service) *FileStore {
	return &FileStore{files: files}
}

// Get reads stored file metadata by ID.
func (f *FileStore) Get(ctx context.Context, fileID string) (queue.StoredFile, error) {
	file, err := f.files.Get(ctx, fileID)
	if err != nil {
		return queue.StoredFile{}, fmt.Errorf("read stored file: %w", err)
	}
	return queue.StoredFile{ID: file.ID, Name: file.Name, MimeType: file.MimeType, Size: file.Size}, nil
}

// Retain binds fileID to conversationID inside the caller's transaction.
func (f *FileStore) Retain(ctx context.Context, fileID, conversationID string) error {
	if err := f.files.Retain(ctx, fileID, filestore.Owner{Kind: conversation.OwnerKind, ID: conversationID}); err != nil {
		return fmt.Errorf("retain stored file: %w", err)
	}
	return nil
}

// Release releases all attachment ownership records held by conversationID.
func (f *FileStore) Release(ctx context.Context, conversationID string) error {
	if err := f.files.Release(ctx, filestore.Owner{Kind: conversation.OwnerKind, ID: conversationID}); err != nil {
		return fmt.Errorf("release stored files: %w", err)
	}
	return nil
}
