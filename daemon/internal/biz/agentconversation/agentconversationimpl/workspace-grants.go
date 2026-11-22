package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"syscall"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// GrantWorkspacePreview persists a local file or folder explicitly selected in the desktop.
func (s *Service) GrantWorkspacePreview(ctx context.Context, id, path, kind string) (biz.WorkspaceGrant, error) {
	if _, err := s.read(ctx, id); err != nil {
		return biz.WorkspaceGrant{}, err
	}
	directory, file, err := selectedWorkspaceLocation(path, kind)
	if err != nil {
		return biz.WorkspaceGrant{}, err
	}
	identity, err := workspaceRootIdentity(directory)
	if err != nil {
		return biz.WorkspaceGrant{}, err
	}
	key, err := s.id()
	if err != nil {
		return biz.WorkspaceGrant{}, err
	}
	var row db.WorkspacePreviewGrant
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		var writeErr error
		row, writeErr = s.queries(ctx).UpsertWorkspaceGrant(ctx, db.UpsertWorkspaceGrantParams{
			GrantID: key, ConversationID: id, RootPath: directory, RootIdentity: identity, FileName: file,
		})
		if writeErr != nil {
			return fmt.Errorf("upsert preview grant: %w", writeErr)
		}
		return nil
	})
	if err != nil {
		return biz.WorkspaceGrant{}, fmt.Errorf("save workspace preview grant: %w", err)
	}
	relative := "."
	if file != "" {
		relative = file
	}
	return biz.WorkspaceGrant{ID: row.GrantID, Root: row.RootPath, Path: relative, Kind: kind}, nil
}

func selectedWorkspaceLocation(path, kind string) (root, file string, err error) {
	if !filepath.IsAbs(path) {
		return "", "", errs.ErrInvalidArgument
	}
	canonical, err := filepath.EvalSymlinks(path)
	if err != nil {
		return "", "", fmt.Errorf("resolve selected preview path: %w", err)
	}
	info, err := os.Stat(canonical)
	if err != nil {
		return "", "", fmt.Errorf("stat selected preview path: %w", err)
	}
	switch {
	case kind == "directory" && info.IsDir():
		return canonical, "", nil
	case kind == "file" && info.Mode().IsRegular():
		return filepath.Dir(canonical), filepath.Base(canonical), nil
	default:
		return "", "", errs.ErrInvalidArgument
	}
}

func workspaceRootIdentity(root string) (string, error) {
	info, err := os.Stat(root)
	if err != nil {
		return "", fmt.Errorf("stat selected workspace directory: %w", err)
	}
	return filesystemIdentity(info)
}

func filesystemIdentity(info fs.FileInfo) (string, error) {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok || !info.IsDir() {
		return "", errs.ErrInvalidArgument
	}
	return fmt.Sprintf("%x:%x", stat.Dev, stat.Ino), nil
}

func (s *Service) grantedWorkspace(ctx context.Context, conversation, grantID string) (*os.Root, string, error) {
	grant, err := s.queries(ctx).WorkspaceGrantByID(ctx, db.WorkspaceGrantByIDParams{GrantID: grantID, ConversationID: conversation})
	if errors.Is(err, sql.ErrNoRows) {
		return nil, "", errs.ErrInvalidArgument
	}
	if err != nil {
		return nil, "", fmt.Errorf("read workspace preview permission: %w", err)
	}
	root, err := os.OpenRoot(grant.RootPath)
	if err != nil {
		return nil, "", fmt.Errorf("open selected workspace directory: %w", err)
	}
	if err := matchWorkspaceIdentity(root, grant.RootIdentity); err != nil {
		return nil, "", errors.Join(err, root.Close())
	}
	return root, grant.FileName, nil
}

func matchWorkspaceIdentity(root *os.Root, expected string) error {
	info, err := fs.Stat(root.FS(), ".")
	if err != nil {
		return fmt.Errorf("stat authorized workspace directory: %w", err)
	}
	identity, err := filesystemIdentity(info)
	if err != nil || identity != expected {
		return fmt.Errorf("selected workspace directory changed: %w", errors.Join(err, errs.ErrInvalidArgument))
	}
	return nil
}
