// Package workspace implements safe workspace browsing, preview grants, folder projects, and provider permission defaults.
package workspace

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	maxWorkspaceEntries = 1000
	maxPreviewBytes     = 10 << 20
	maxTextPreviewBytes = 1 << 20
	maxWorkspaceHints   = 8
	maxProjectFolders   = 512
)

// GrantRecord is a persisted workspace preview grant row.
type GrantRecord struct {
	GrantID        string
	ConversationID string
	RootPath       string
	RootIdentity   string
	FileName       string
}

// DirEntry describes one file or directory entry returned by WorkspaceFS.
type DirEntry struct {
	Name      string
	IsDir     bool
	IsRegular bool
}

// SelectionResult is the validated filesystem metadata for a newly granted file or directory.
type SelectionResult struct {
	RootPath     string
	FileName     string
	RootIdentity string
}

// GrantRepo persists workspace preview grants.
type GrantRepo interface {
	UpsertWorkspaceGrant(ctx context.Context, grant *GrantRecord) (GrantRecord, error)
	WorkspaceGrantByID(ctx context.Context, conversationID, grantID string) (GrantRecord, bool, error)
	ListWorkspaceGrants(ctx context.Context, conversationID string) ([]GrantRecord, error)
}

// ConversationWorkspace resolves a conversation's existence and working directory.
type ConversationWorkspace interface {
	ReadRecord(ctx context.Context, id string) (conversation.Record, error)
	SessionCwd(ctx context.Context, id string) (string, error)
}

// FS encapsulates all local filesystem, symlink, inode identity, and MIME sniffing operations.
type FS interface {
	CanonicalPath(path string) (string, error)
	ResolveSelection(path, kind string) (SelectionResult, error)
	ReadDir(rootPath, rootIdentity, relative string) ([]DirEntry, error)
	OpenPreviewFile(rootPath, rootIdentity, relative string, exactFile bool) (io.ReadCloser, error)
	DetectMIME(prefix []byte, name string) (mimeType string, binary bool)
	HasResource(rootPath, rootIdentity, relative, kind string, exactFile bool) (found, denied bool, err error)
	ListTopLevelDirs(rootPath string, maxEntries int) (folders []string, incomplete bool, err error)
	DefaultWorkspaceDir() (string, error)
	ResolveProjectDir(path string) (string, error)
}

// Explorer implements bounded workspace directory listing, file preview, resource lookup, and preview grants.
type Explorer struct {
	conv   ConversationWorkspace
	grants GrantRepo
	fs     FS
	tx     conversation.Tx
	ids    idgen.Generator
}

// NewExplorer constructs a workspace Explorer.
func NewExplorer(conv ConversationWorkspace, grants GrantRepo, wfs FS, tx conversation.Tx, ids idgen.Generator) *Explorer {
	return &Explorer{conv: conv, grants: grants, fs: wfs, tx: tx, ids: ids}
}

// ListWorkspaceDirectory reads folders before files, inside the assigned workspace.
func (e *Explorer) ListWorkspaceDirectory(ctx context.Context, id string, access contract.WorkspaceAccess) (contract.WorkspaceDirectory, error) {
	relative := access.Path
	if relative == "" {
		relative = "."
	}
	rootPath, rootIdentity, onlyFile, err := e.workspaceTarget(ctx, id, access.GrantID)
	if err != nil {
		return contract.WorkspaceDirectory{}, err
	}
	if onlyFile != "" {
		return contract.WorkspaceDirectory{}, errs.ErrInvalidArgument
	}
	relative, err = e.relativeWorkspacePath(rootPath, relative)
	if err != nil {
		return contract.WorkspaceDirectory{}, err
	}
	entries, err := e.fs.ReadDir(rootPath, rootIdentity, relative)
	if err != nil {
		return contract.WorkspaceDirectory{}, fmt.Errorf("list workspace directory: %w", err)
	}
	return buildWorkspaceDirectory(relative, entries), nil
}

// ReadWorkspaceFile serves bounded previews of regular files within the assigned root.
func (e *Explorer) ReadWorkspaceFile(ctx context.Context, id string, access contract.WorkspaceAccess) (_ contract.WorkspaceFile, err error) {
	rootPath, rootIdentity, onlyFile, err := e.workspaceTarget(ctx, id, access.GrantID)
	if err != nil {
		return contract.WorkspaceFile{}, err
	}
	relative, err := e.relativeWorkspacePath(rootPath, access.Path)
	if err != nil {
		return contract.WorkspaceFile{}, err
	}
	if relative == "." || (onlyFile != "" && onlyFile != relative) {
		return contract.WorkspaceFile{}, errs.ErrInvalidArgument
	}
	rc, err := e.fs.OpenPreviewFile(rootPath, rootIdentity, relative, onlyFile != "")
	if err != nil {
		return contract.WorkspaceFile{}, fmt.Errorf("open workspace file: %w", err)
	}
	defer func() {
		if closeErr := rc.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close workspace preview resource: %w", closeErr))
		}
	}()
	return e.readPreviewContents(bufio.NewReader(rc), relative)
}

// LocateWorkspaceResource checks lexical containment before touching the filesystem.
// Every resulting path is read again through the original root or grant.
func (e *Explorer) LocateWorkspaceResource(ctx context.Context, id string, query contract.WorkspaceLookup) (contract.WorkspaceLocation, error) {
	if !validWorkspaceLocation(query.Path) || (query.Kind != "file" && query.Kind != "directory") {
		return contract.WorkspaceLocation{}, errs.ErrInvalidArgument
	}
	sources, err := e.workspaceSources(ctx, id)
	if err != nil {
		return contract.WorkspaceLocation{}, err
	}
	result, err := e.locateWorkspace(ctx, sources, query.Path, query.Kind)
	if err != nil || result.Location != nil || result.Problem != "missing" || filepath.IsAbs(query.Path) {
		return result, err
	}
	if query.Incomplete || len(query.Hints) > maxWorkspaceHints {
		return contract.WorkspaceLocation{Problem: "incomplete"}, nil
	}
	return e.locateWorkspaceHints(ctx, sources, &query)
}

// GrantWorkspacePreview persists a local file or folder explicitly selected in the desktop.
func (e *Explorer) GrantWorkspacePreview(ctx context.Context, id, targetPath, kind string) (contract.WorkspaceGrant, error) {
	if _, err := e.conv.ReadRecord(ctx, id); err != nil {
		return contract.WorkspaceGrant{}, fmt.Errorf("verify conversation for preview grant: %w", err)
	}
	if !filepath.IsAbs(targetPath) || (kind != "directory" && kind != "file") {
		return contract.WorkspaceGrant{}, errs.ErrInvalidArgument
	}
	selection, err := e.fs.ResolveSelection(targetPath, kind)
	if err != nil {
		return contract.WorkspaceGrant{}, fmt.Errorf("resolve preview grant selection: %w", err)
	}
	key, err := e.ids.New()
	if err != nil {
		return contract.WorkspaceGrant{}, fmt.Errorf("assign preview grant ID: %w", err)
	}
	var row GrantRecord
	err = e.tx.InTx(ctx, func(ctx context.Context) error {
		var writeErr error
		row, writeErr = e.grants.UpsertWorkspaceGrant(ctx, &GrantRecord{
			GrantID: key.String(), ConversationID: id,
			RootPath: selection.RootPath, RootIdentity: selection.RootIdentity, FileName: selection.FileName,
		})
		if writeErr != nil {
			return fmt.Errorf("upsert preview grant: %w", writeErr)
		}
		return nil
	})
	if err != nil {
		return contract.WorkspaceGrant{}, fmt.Errorf("save workspace preview grant: %w", err)
	}
	relative := "."
	if selection.FileName != "" {
		relative = selection.FileName
	}
	return contract.WorkspaceGrant{ID: row.GrantID, Root: row.RootPath, Path: relative, Kind: kind}, nil
}

type workspaceSource struct {
	id, directory, identity, file string
}

func (e *Explorer) workspaceTarget(ctx context.Context, id, grantID string) (rootPath, rootIdentity, onlyFile string, err error) {
	if grantID != "" {
		grant, found, err := e.grants.WorkspaceGrantByID(ctx, id, grantID)
		if err != nil {
			return "", "", "", fmt.Errorf("read workspace preview permission: %w", err)
		}
		if !found {
			return "", "", "", errs.ErrInvalidArgument
		}
		return grant.RootPath, grant.RootIdentity, grant.FileName, nil
	}
	cwd, err := e.conv.SessionCwd(ctx, id)
	if err != nil {
		return "", "", "", fmt.Errorf("read conversation workspace: %w", err)
	}
	if !filepath.IsAbs(cwd) {
		return "", "", "", fmt.Errorf("conversation has no working directory: %w", errs.ErrInvalidArgument)
	}
	return cwd, "", "", nil
}

func (e *Explorer) relativeWorkspacePath(rootPath, value string) (string, error) {
	if filepath.IsAbs(value) {
		canonical, err := e.fs.CanonicalPath(rootPath)
		if err != nil {
			return "", fmt.Errorf("resolve workspace root: %w", err)
		}
		value, err = filepath.Rel(canonical, value)
		if err != nil {
			return "", fmt.Errorf("locate workspace resource: %w", err)
		}
	}
	value = filepath.ToSlash(value)
	if !fs.ValidPath(value) {
		return "", fmt.Errorf("resource is outside the conversation directory: %w", errs.ErrInvalidArgument)
	}
	return value, nil
}

func (e *Explorer) readPreviewContents(reader *bufio.Reader, name string) (contract.WorkspaceFile, error) {
	prefix, err := reader.Peek(512)
	if err != nil && !errors.Is(err, io.EOF) {
		return contract.WorkspaceFile{}, fmt.Errorf("detect workspace preview type: %w", err)
	}
	mimeType, binary := e.fs.DetectMIME(prefix, name)
	limit := maxTextPreviewBytes
	if binary {
		limit = maxPreviewBytes
	}
	content, err := io.ReadAll(io.LimitReader(reader, int64(limit)+1))
	if err != nil {
		return contract.WorkspaceFile{}, fmt.Errorf("read workspace file: %w", err)
	}
	truncated := len(content) > limit
	if binary && truncated {
		return contract.WorkspaceFile{}, fmt.Errorf("preview requires images and PDFs up to 10 MiB: %w", errs.ErrInvalidArgument)
	}
	if truncated {
		content = completeUTF8Prefix(content[:limit])
	}
	if !binary && (bytes.ContainsRune(content, 0) || !utf8.Valid(content)) {
		return contract.WorkspaceFile{}, fmt.Errorf("preview requires an image, a PDF or UTF-8 text: %w", errs.ErrInvalidArgument)
	}
	return contract.WorkspaceFile{Path: name, MIMEType: mimeType, Content: content, Truncated: truncated}, nil
}

func (e *Explorer) workspaceSources(ctx context.Context, id string) ([]workspaceSource, error) {
	cwd, err := e.conv.SessionCwd(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("read workspace conversation: %w", err)
	}
	grants, err := e.grants.ListWorkspaceGrants(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list authorized workspace locations: %w", err)
	}
	sources := make([]workspaceSource, 1, len(grants)+1)
	sources[0].directory = cwd
	for _, grant := range grants {
		sources = append(sources, workspaceSource{grant.GrantID, grant.RootPath, grant.RootIdentity, grant.FileName})
	}
	return sources, nil
}

func (e *Explorer) locateWorkspace(ctx context.Context, sources []workspaceSource, value, kind string) (contract.WorkspaceLocation, error) {
	result := contract.WorkspaceLocation{Problem: "denied"}
	for i := range sources {
		if err := ctx.Err(); err != nil {
			return result, fmt.Errorf("locate workspace path: %w", err)
		}
		source := &sources[i]
		relative, ok := e.sourceRelative(source, value)
		if !ok {
			continue
		}
		found, denied, err := e.fs.HasResource(source.directory, source.identity, relative, kind, source.file != "")
		if err != nil {
			return result, fmt.Errorf("inspect authorized resource: %w", err)
		}
		if found {
			return contract.WorkspaceLocation{Location: &contract.WorkspaceGrant{
				ID: source.id, Root: source.directory, Path: relative, Kind: kind,
			}}, nil
		}
		if !denied {
			result.Problem = "missing"
		}
	}
	return result, nil
}

func (e *Explorer) sourceRelative(source *workspaceSource, value string) (string, bool) {
	if !filepath.IsAbs(source.directory) {
		return "", false
	}
	relative := filepath.Clean(value)
	if filepath.IsAbs(relative) {
		var contained bool
		relative, contained = e.absoluteRelative(source, relative)
		if !contained {
			return "", false
		}
	} else if source.id != "" {
		return "", false
	}
	relative = filepath.ToSlash(relative)
	return relative, source.file == "" || source.file == relative
}

func (e *Explorer) absoluteRelative(source *workspaceSource, absolute string) (string, bool) {
	if relative, contained := workspaceRelativePath(source.directory, absolute); contained || source.id != "" {
		return relative, contained
	}
	canonical, err := e.fs.CanonicalPath(source.directory)
	if err != nil || canonical == source.directory {
		return "", false
	}
	return workspaceRelativePath(canonical, absolute)
}

func (e *Explorer) locateWorkspaceHints(ctx context.Context, sources []workspaceSource, query *contract.WorkspaceLookup) (contract.WorkspaceLocation, error) {
	suffix := "/" + filepath.ToSlash(filepath.Clean(query.Path))
	seen := make(map[string]bool, len(query.Hints))
	var found *contract.WorkspaceGrant
	unresolved := 0
	problem := "missing"
	for _, hint := range query.Hints {
		if seen[hint] || !validWorkspaceLocation(hint) || !strings.HasSuffix(hint, suffix) {
			continue
		}
		seen[hint] = true
		try, err := e.locateWorkspace(ctx, sources, hint, query.Kind)
		if err != nil {
			return contract.WorkspaceLocation{}, err
		}
		if try.Location == nil {
			unresolved++
			if try.Problem == "denied" {
				problem = try.Problem
			}
			continue
		}
		if found != nil && *found != *try.Location {
			return contract.WorkspaceLocation{Problem: "ambiguous"}, nil
		}
		found = try.Location
	}
	if len(seen) > 1 && (found == nil || unresolved > 0) {
		return contract.WorkspaceLocation{Problem: "ambiguous"}, nil
	}
	if found != nil {
		return contract.WorkspaceLocation{Location: found}, nil
	}
	if hint := relativeWorkspaceHint(seen); hint != "" {
		return e.locateInWorkspaceProjects(ctx, &sources[0], hint, query.Kind)
	}
	return contract.WorkspaceLocation{Problem: problem}, nil
}

func (e *Explorer) locateInWorkspaceProjects(ctx context.Context, source *workspaceSource, hint, kind string) (contract.WorkspaceLocation, error) {
	folders, incomplete, err := e.fs.ListTopLevelDirs(source.directory, maxProjectFolders)
	if err != nil {
		return contract.WorkspaceLocation{}, fmt.Errorf("list conversation projects: %w", err)
	}
	if incomplete {
		return contract.WorkspaceLocation{Problem: "incomplete"}, nil
	}
	var found *contract.WorkspaceGrant
	for _, folder := range folders {
		if err := ctx.Err(); err != nil {
			return contract.WorkspaceLocation{}, fmt.Errorf("locate referenced project file: %w", err)
		}
		candidate := filepath.ToSlash(filepath.Join(folder, hint))
		exists, _, err := e.fs.HasResource(source.directory, source.identity, candidate, kind, source.file != "")
		if err != nil {
			return contract.WorkspaceLocation{}, fmt.Errorf("inspect project resource: %w", err)
		}
		if exists {
			if found != nil {
				return contract.WorkspaceLocation{Problem: "ambiguous"}, nil
			}
			found = &contract.WorkspaceGrant{Root: source.directory, Path: candidate, Kind: kind}
		}
	}
	if found == nil {
		return contract.WorkspaceLocation{Problem: "missing"}, nil
	}
	return contract.WorkspaceLocation{Location: found}, nil
}

func buildWorkspaceDirectory(relative string, entries []DirEntry) contract.WorkspaceDirectory {
	result := contract.WorkspaceDirectory{Path: relative}
	for _, entry := range entries {
		if !utf8.ValidString(entry.Name) {
			continue
		}
		switch {
		case entry.IsDir:
			result.Entries = append(result.Entries, contract.WorkspaceEntry{Name: entry.Name, Path: path.Join(relative, entry.Name), Kind: "directory"})
		case entry.IsRegular:
			result.Entries = append(result.Entries, contract.WorkspaceEntry{Name: entry.Name, Path: path.Join(relative, entry.Name), Kind: "file"})
		}
	}
	slices.SortStableFunc(result.Entries, func(a, b contract.WorkspaceEntry) int {
		return strings.Compare(a.Kind, b.Kind)
	})
	if len(result.Entries) > maxWorkspaceEntries {
		result.Truncated = true
		result.Entries = result.Entries[:maxWorkspaceEntries]
	}
	return result
}

func completeUTF8Prefix(content []byte) []byte {
	last := len(content) - 1
	for last > len(content)-utf8.UTFMax && !utf8.RuneStart(content[last]) {
		last--
	}
	if !utf8.FullRune(content[last:]) {
		return content[:last]
	}
	return content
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

func workspaceRelativePath(directory, absolute string) (string, bool) {
	relative, err := filepath.Rel(directory, absolute)
	return relative, err == nil && fs.ValidPath(filepath.ToSlash(relative))
}

func relativeWorkspaceHint(candidates map[string]bool) string {
	for hint := range candidates {
		if !filepath.IsAbs(hint) {
			return hint
		}
	}
	return ""
}
