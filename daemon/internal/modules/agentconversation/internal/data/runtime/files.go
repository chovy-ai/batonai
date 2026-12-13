package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// FileOwner is the filestore owner of everything a session retains.
func FileOwner(sessionID string) filestore.Owner {
	return filestore.Owner{Kind: "session", ID: sessionID}
}

// Files adapts filestore to the engine; a session owns its files as FileOwner(sessionID).
type Files struct {
	files filestore.Service
}

var _ conversation.Files = (*Files)(nil)

// NewFiles builds the adapter without IO.
func NewFiles(files filestore.Service) *Files { return &Files{files: files} }

// Put stores content outside any write transaction.
func (f *Files) Put(ctx context.Context, in conversation.PutFile) (conversation.File, error) {
	file, err := f.files.Put(ctx, filestore.PutInput{Body: in.Body, Name: in.Name, MimeType: in.MimeType, MaxBytes: in.MaxBytes})
	if err != nil {
		return conversation.File{}, fmt.Errorf("put session file: %w", err)
	}
	return fileOf(&file), nil
}

// Get reads a stored file's metadata.
func (f *Files) Get(ctx context.Context, id string) (conversation.File, error) {
	file, err := f.files.Get(ctx, id)
	if err != nil {
		return conversation.File{}, fmt.Errorf("get session file: %w", err)
	}
	return fileOf(&file), nil
}

// Retain records that the session references the file, in the caller's transaction.
func (f *Files) Retain(ctx context.Context, fileID, sessionID string) error {
	if err := f.files.Retain(ctx, fileID, FileOwner(sessionID)); err != nil {
		return fmt.Errorf("retain session file: %w", err)
	}
	return nil
}

// Release drops every file reference of the session, in the caller's transaction.
func (f *Files) Release(ctx context.Context, sessionID string) error {
	if err := f.files.Release(ctx, FileOwner(sessionID)); err != nil {
		return fmt.Errorf("release session files: %w", err)
	}
	return nil
}

func fileOf(file *filestore.File) conversation.File {
	return conversation.File{ID: file.ID, Path: file.Path, Name: file.Name, MimeType: file.MimeType, Size: file.Size}
}
