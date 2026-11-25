// Package storage adapts infra/filestore and local path validation for modules/issue.
package storage

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
)

// FileStore adapts infra/filestore to issue board, comment, and execution ports.
type FileStore struct {
	files filestore.Service
}

var (
	_ board.FileStorage      = (*FileStore)(nil)
	_ comment.FileStorage    = (*FileStore)(nil)
	_ execution.FileResolver = (*FileStore)(nil)
)

// NewFileStore constructs a FileStore adapter backed by infra/filestore.
func NewFileStore(files filestore.Service) *FileStore {
	return &FileStore{files: files}
}

// ResolveFiles resolves file metadata for fileIDs outside a write transaction.
func (s *FileStore) ResolveFiles(ctx context.Context, fileIDs []string) ([]contract.FileRef, error) {
	if len(fileIDs) == 0 {
		return nil, nil
	}
	if s.files == nil {
		return nil, contract.ErrInvalidIssueFile
	}
	seen := make(map[string]struct{}, len(fileIDs))
	out := make([]contract.FileRef, 0, len(fileIDs))
	for _, rawID := range fileIDs {
		id := strings.TrimSpace(rawID)
		if id == "" {
			return nil, contract.ErrInvalidIssueFile
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}
		f, err := s.files.Get(ctx, id)
		if err != nil {
			if errors.Is(err, filestore.ErrNotFound) {
				return nil, contract.ErrInvalidIssueFile
			}
			return nil, fmt.Errorf("resolve file %s: %w", id, err)
		}
		out = append(out, contract.FileRef{
			ID:       f.ID,
			Name:     f.Name,
			MimeType: f.MimeType,
			Size:     f.Size,
		})
	}
	return out, nil
}

// ReplaceOwnerFiles atomically releases previous file references for owner and retains fileIDs inside the caller's tx.
func (s *FileStore) ReplaceOwnerFiles(ctx context.Context, ownerKind, ownerID string, fileIDs []string) error {
	if s.files == nil {
		if len(fileIDs) == 0 {
			return nil
		}
		return contract.ErrInvalidIssueFile
	}
	owner := filestore.Owner{Kind: ownerKind, ID: ownerID}
	if err := s.files.Release(ctx, owner); err != nil {
		return fmt.Errorf("release files for %s/%s: %w", ownerKind, ownerID, err)
	}
	for _, id := range fileIDs {
		if err := s.files.Retain(ctx, id, owner); err != nil {
			if errors.Is(err, filestore.ErrNotFound) {
				return contract.ErrInvalidIssueFile
			}
			return fmt.Errorf("retain file %s for %s/%s: %w", id, ownerKind, ownerID, err)
		}
	}
	return nil
}

// ReleaseOwner releases all filestore references held by owner inside the caller's tx.
func (s *FileStore) ReleaseOwner(ctx context.Context, ownerKind, ownerID string) error {
	if s.files == nil {
		return nil
	}
	if err := s.files.Release(ctx, filestore.Owner{Kind: ownerKind, ID: ownerID}); err != nil {
		return fmt.Errorf("release files for %s/%s: %w", ownerKind, ownerID, err)
	}
	return nil
}

// LocalPath returns the daemon-local filesystem path for a stored file ID.
func (s *FileStore) LocalPath(ctx context.Context, fileID string) (string, error) {
	if s.files == nil {
		return "", contract.ErrInvalidIssueFile
	}
	f, err := s.files.Get(ctx, fileID)
	if err != nil {
		if errors.Is(err, filestore.ErrNotFound) {
			return "", contract.ErrInvalidIssueFile
		}
		return "", fmt.Errorf("resolve local path for file %s: %w", fileID, err)
	}
	return f.Path, nil
}
