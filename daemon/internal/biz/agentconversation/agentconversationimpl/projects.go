package agentconversationimpl

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"time"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (s *Service) defaultFolderProject() (biz.FolderProject, error) {
	path, err := s.paths.DefaultWorkspace()
	if err != nil {
		return biz.FolderProject{}, fmt.Errorf("prepare conversation project: %w", err)
	}
	resolved, err := filepath.EvalSymlinks(path)
	if err != nil {
		return biz.FolderProject{}, fmt.Errorf("resolve default workspace: %w", err)
	}
	return biz.FolderProject{ID: "unassigned", Path: resolved, Default: true}, nil
}

func (s *Service) listFolderProjects(ctx context.Context, queries *db.Queries, defaultProject biz.FolderProject, now time.Time) ([]biz.FolderProject, error) {
	rows, err := queries.ListFolderProjects(ctx)
	if err != nil {
		return nil, fmt.Errorf("list conversation projects: %w", err)
	}
	projects := make([]biz.FolderProject, 0, len(rows)+1)
	for _, row := range rows {
		projects = append(projects, biz.FolderProject{
			ID:          row.ID,
			Path:        row.Path,
			Title:       row.Title,
			IconDataURL: s.resolveProjectIconDataURL(row.Path, now),
		})
	}
	return append(projects, defaultProject), nil
}

// AddFolderProject records a real directory and reuses its project on repeated selection.
func (s *Service) AddFolderProject(ctx context.Context, path string) (biz.FolderProject, error) {
	path, err := projectDirectory(path)
	if err != nil {
		return biz.FolderProject{}, err
	}
	defaultProject, err := s.defaultFolderProject()
	if err != nil || path == defaultProject.Path {
		return defaultProject, err
	}
	id, err := s.id()
	if err != nil {
		return biz.FolderProject{}, err
	}
	var project biz.FolderProject
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		if err := q.InsertFolderProject(ctx, db.InsertFolderProjectParams{
			ID: id, Path: path, Title: filepath.Base(path), CreatedAt: s.clock.Now().UnixMilli(),
		}); err != nil {
			return fmt.Errorf("save conversation project: %w", err)
		}
		row, err := q.FolderProjectByPath(ctx, path)
		if err != nil {
			return fmt.Errorf("read saved conversation project: %w", err)
		}
		project = biz.FolderProject{
			ID:          row.ID,
			Path:        row.Path,
			Title:       row.Title,
			IconDataURL: s.resolveProjectIconDataURL(row.Path, s.clock.Now()),
		}
		return nil
	})
	if err != nil {
		return project, fmt.Errorf("register folder project: %w", err)
	}
	return project, nil
}

func projectDirectory(path string) (string, error) {
	if !filepath.IsAbs(path) {
		return "", errs.ErrInvalidArgument
	}
	resolved, err := filepath.EvalSymlinks(path)
	if err != nil {
		return "", fmt.Errorf("resolve project directory: %w: %w", errs.ErrInvalidArgument, err)
	}
	info, err := os.Stat(resolved)
	if err != nil {
		return "", fmt.Errorf("read project directory: %w: %w", errs.ErrInvalidArgument, err)
	}
	if !info.IsDir() {
		return "", errs.ErrInvalidArgument
	}
	return resolved, nil
}
