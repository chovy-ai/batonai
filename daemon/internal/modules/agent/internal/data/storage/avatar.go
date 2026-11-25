// Package storage adapts infra/filestore to manage avatar blob references for agents.
package storage

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
)

// AvatarStore retains and releases agent avatar files through filestore.Service.
type AvatarStore struct {
	files filestore.Service
}

var _ definition.AvatarStore = (*AvatarStore)(nil)

// NewAvatarStore constructs an AvatarStore adapter around filestore.Service.
func NewAvatarStore(files filestore.Service) *AvatarStore {
	return &AvatarStore{files: files}
}

// Get verifies that the avatar file exists in filestore.
func (s *AvatarStore) Get(ctx context.Context, fileID string) error {
	if _, err := s.files.Get(ctx, fileID); err != nil {
		return fmt.Errorf("read agent avatar file: %w", err)
	}
	return nil
}

// Retain binds the avatar file to the owning agent definition.
func (s *AvatarStore) Retain(ctx context.Context, fileID, agentID string) error {
	if err := s.files.Retain(ctx, fileID, filestore.Owner{Kind: "agent", ID: agentID}); err != nil {
		return fmt.Errorf("retain agent avatar: %w", err)
	}
	return nil
}

// Release removes any avatar file reference held by the agent definition.
func (s *AvatarStore) Release(ctx context.Context, agentID string) error {
	if err := s.files.Release(ctx, filestore.Owner{Kind: "agent", ID: agentID}); err != nil {
		return fmt.Errorf("release agent avatar: %w", err)
	}
	return nil
}
