package agentconversationimpl

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"unicode/utf8"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

const maxWorkspaceHints = 8

type workspaceSource struct {
	id, directory, identity, file string
}

// LocateWorkspaceResource checks lexical containment before touching the filesystem.
// Every resulting path is read again through the original root or grant.
func (s *Service) LocateWorkspaceResource(ctx context.Context, id string, query biz.WorkspaceLookup) (biz.WorkspaceLocation, error) {
	if !validWorkspaceLocation(query.Path) || (query.Kind != "file" && query.Kind != "directory") {
		return biz.WorkspaceLocation{}, errs.ErrInvalidArgument
	}
	sources, err := s.workspaceSources(ctx, id)
	if err != nil {
		return biz.WorkspaceLocation{}, err
	}
	result, err := locateWorkspace(ctx, sources, query.Path, query.Kind)
	if err != nil || result.Location != nil || result.Problem != "missing" || filepath.IsAbs(query.Path) {
		return result, err
	}
	if query.Incomplete || len(query.Hints) > maxWorkspaceHints {
		return biz.WorkspaceLocation{Problem: "incomplete"}, nil
	}
	return locateWorkspaceHints(ctx, sources, &query)
}

func (s *Service) workspaceSources(ctx context.Context, id string) ([]workspaceSource, error) {
	row, err := s.read(ctx, id)
	if err != nil {
		return nil, err
	}
	session, err := s.agents.Get(ctx, row.SessionID)
	if err != nil {
		return nil, fmt.Errorf("read workspace conversation: %w", err)
	}
	grants, err := s.queries(ctx).ListWorkspaceGrants(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list authorized workspace locations: %w", err)
	}
	sources := make([]workspaceSource, 1, len(grants)+1)
	sources[0].directory = session.Cwd
	for _, grant := range grants {
		sources = append(sources, workspaceSource{grant.GrantID, grant.RootPath, grant.RootIdentity, grant.FileName})
	}
	return sources, nil
}

func validWorkspaceLocation(value string) bool {
	if value == "" || len(value) > 4096 || !utf8.ValidString(value) || strings.ContainsAny(value, "\x00\r\n") || strings.HasPrefix(value, "//") {
		return false
	}
	for part := range strings.SplitSeq(value, "/") {
		if part == ".." {
			return false
		}
	}
	return filepath.IsAbs(value) || fs.ValidPath(filepath.ToSlash(filepath.Clean(value)))
}

func locateWorkspace(ctx context.Context, sources []workspaceSource, value, kind string) (biz.WorkspaceLocation, error) {
	result := biz.WorkspaceLocation{Problem: "denied"}
	for i := range sources {
		if err := ctx.Err(); err != nil {
			return result, fmt.Errorf("locate workspace path: %w", err)
		}
		source := &sources[i]
		relative, ok := source.relative(value)
		if !ok {
			continue
		}
		found, err := source.hasResource(relative, kind)
		if err != nil && !errors.Is(err, fs.ErrPermission) && !errors.Is(err, syscall.EXDEV) {
			return result, err
		}
		if found {
			return biz.WorkspaceLocation{Location: &biz.WorkspaceGrant{
				ID: source.id, Root: source.directory, Path: relative, Kind: kind,
			}}, nil
		}
		if err == nil {
			result.Problem = "missing"
		}
	}
	return result, nil
}

func (source *workspaceSource) relative(value string) (string, bool) {
	if !filepath.IsAbs(source.directory) {
		return "", false
	}
	relative := filepath.Clean(value)
	if filepath.IsAbs(relative) {
		var contained bool
		relative, contained = source.absoluteRelative(relative)
		if !contained {
			return "", false
		}
	} else if source.id != "" {
		return "", false
	}
	relative = filepath.ToSlash(relative)
	return relative, source.file == "" || source.file == relative
}

func (source *workspaceSource) absoluteRelative(absolute string) (string, bool) {
	if relative, contained := workspaceRelativePath(source.directory, absolute); contained || source.id != "" {
		return relative, contained
	}
	// Agent output can use the canonical spelling of the selected root.
	// Resolve only that root, never the untrusted link target.
	canonical, err := filepath.EvalSymlinks(source.directory)
	if err != nil || canonical == source.directory {
		return "", false
	}
	return workspaceRelativePath(canonical, absolute)
}

func workspaceRelativePath(directory, absolute string) (string, bool) {
	relative, err := filepath.Rel(directory, absolute)
	return relative, err == nil && fs.ValidPath(filepath.ToSlash(relative))
}

func (source *workspaceSource) hasResource(relative, kind string) (_ bool, err error) {
	root, err := os.OpenRoot(source.directory)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("open authorized workspace: %w", err)
	}
	defer closeWorkspaceResource(root, &err)
	if source.identity != "" {
		if err := matchWorkspaceIdentity(root, source.identity); err != nil {
			if errors.Is(err, errs.ErrInvalidArgument) {
				return false, fmt.Errorf("validate authorized workspace: %w: %w", fs.ErrPermission, err)
			}
			return false, err
		}
	}
	var info fs.FileInfo
	if source.file != "" {
		info, err = root.Lstat(filepath.FromSlash(relative))
	} else {
		info, err = root.Stat(filepath.FromSlash(relative))
	}
	if errors.Is(err, fs.ErrNotExist) || errors.Is(err, syscall.ENOTDIR) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("inspect authorized resource: %w", err)
	}
	return (kind == "directory" && info.IsDir()) || (kind == "file" && info.Mode().IsRegular()), nil
}

func locateWorkspaceHints(ctx context.Context, sources []workspaceSource, query *biz.WorkspaceLookup) (biz.WorkspaceLocation, error) {
	suffix := "/" + filepath.ToSlash(filepath.Clean(query.Path))
	seen := make(map[string]bool, len(query.Hints))
	var found *biz.WorkspaceGrant
	unresolved := 0
	problem := "missing"
	for _, hint := range query.Hints {
		if seen[hint] || !validWorkspaceLocation(hint) || !strings.HasSuffix(hint, suffix) {
			continue
		}
		seen[hint] = true
		try, err := locateWorkspace(ctx, sources, hint, query.Kind)
		if err != nil {
			return biz.WorkspaceLocation{}, err
		}
		if try.Location == nil {
			unresolved++
			if try.Problem == "denied" {
				problem = try.Problem
			}
			continue
		}
		if found != nil && *found != *try.Location {
			return biz.WorkspaceLocation{Problem: "ambiguous"}, nil
		}
		found = try.Location
	}
	if len(seen) > 1 && (found == nil || unresolved > 0) {
		return biz.WorkspaceLocation{Problem: "ambiguous"}, nil
	}
	if found != nil {
		return biz.WorkspaceLocation{Location: found}, nil
	}
	if hint := relativeWorkspaceHint(seen); hint != "" {
		return locateInWorkspaceProjects(ctx, &sources[0], hint, query.Kind)
	}
	return biz.WorkspaceLocation{Problem: problem}, nil
}

func relativeWorkspaceHint(candidates map[string]bool) string {
	for hint := range candidates {
		if !filepath.IsAbs(hint) {
			return hint
		}
	}
	return ""
}

func locateInWorkspaceProjects(ctx context.Context, source *workspaceSource, hint, kind string) (biz.WorkspaceLocation, error) {
	folders, incomplete, err := workspaceProjectFolders(source.directory)
	if err != nil {
		return biz.WorkspaceLocation{}, err
	}
	if incomplete {
		return biz.WorkspaceLocation{Problem: "incomplete"}, nil
	}
	var found *biz.WorkspaceGrant
	for _, folder := range folders {
		if err := ctx.Err(); err != nil {
			return biz.WorkspaceLocation{}, fmt.Errorf("locate referenced project file: %w", err)
		}
		candidate := filepath.ToSlash(filepath.Join(folder, hint))
		exists, err := source.hasResource(candidate, kind)
		if err != nil {
			return biz.WorkspaceLocation{}, err
		}
		if exists {
			if found != nil {
				return biz.WorkspaceLocation{Problem: "ambiguous"}, nil
			}
			found = &biz.WorkspaceGrant{Root: source.directory, Path: candidate, Kind: kind}
		}
	}
	if found == nil {
		return biz.WorkspaceLocation{Problem: "missing"}, nil
	}
	return biz.WorkspaceLocation{Location: found}, nil
}

func workspaceProjectFolders(directory string) (_ []string, incomplete bool, err error) {
	const maxEntries = 512
	root, err := os.OpenRoot(directory)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, fmt.Errorf("open conversation directory for project lookup: %w", err)
	}
	defer closeWorkspaceResource(root, &err)
	file, err := root.Open(".")
	if err != nil {
		return nil, false, fmt.Errorf("open conversation project list: %w", err)
	}
	defer closeWorkspaceResource(file, &err)
	entries, err := file.ReadDir(maxEntries + 1)
	if err != nil && !errors.Is(err, io.EOF) {
		return nil, false, fmt.Errorf("list conversation projects: %w", err)
	}
	if len(entries) > maxEntries {
		return nil, true, nil
	}
	folders := make([]string, 0, len(entries))
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() && !strings.HasPrefix(name, ".") && name != "node_modules" && utf8.ValidString(name) {
			folders = append(folders, name)
		}
	}
	return folders, false, nil
}
