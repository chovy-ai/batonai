package agentconversationimpl

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"

	"golang.org/x/sys/unix"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	maxWorkspaceEntries = 1000
	maxPreviewBytes     = 10 << 20
	maxTextPreviewBytes = 1 << 20
)

// ListWorkspaceDirectory reads folders before files, inside the assigned workspace.
func (s *Service) ListWorkspaceDirectory(ctx context.Context, id string, access biz.WorkspaceAccess) (_ biz.WorkspaceDirectory, err error) {
	relative := access.Path
	if relative == "" {
		relative = "."
	}
	root, onlyFile, err := s.workspaceRoot(ctx, id, access.GrantID)
	if err != nil {
		return biz.WorkspaceDirectory{}, err
	}
	defer closeWorkspaceResource(root, &err)
	if onlyFile != "" {
		return biz.WorkspaceDirectory{}, errs.ErrInvalidArgument
	}
	relative, err = relativeWorkspacePath(root, relative)
	if err != nil {
		return biz.WorkspaceDirectory{}, err
	}
	entries, err := fs.ReadDir(root.FS(), relative)
	if err != nil {
		return biz.WorkspaceDirectory{}, fmt.Errorf("list workspace directory: %w", err)
	}
	return workspaceDirectory(relative, entries), nil
}

func workspaceDirectory(relative string, entries []fs.DirEntry) biz.WorkspaceDirectory {
	result := biz.WorkspaceDirectory{Path: relative}
	for _, entry := range entries {
		if !utf8.ValidString(entry.Name()) {
			continue
		}
		switch {
		case entry.IsDir():
			result.Entries = append(result.Entries, biz.WorkspaceEntry{Name: entry.Name(), Path: path.Join(relative, entry.Name()), Kind: "directory"})
		case entry.Type().IsRegular():
			result.Entries = append(result.Entries, biz.WorkspaceEntry{Name: entry.Name(), Path: path.Join(relative, entry.Name()), Kind: "file"})
		}
	}
	slices.SortStableFunc(result.Entries, func(a, b biz.WorkspaceEntry) int {
		return strings.Compare(a.Kind, b.Kind)
	})
	if len(result.Entries) > maxWorkspaceEntries {
		result.Truncated = true
		result.Entries = result.Entries[:maxWorkspaceEntries]
	}
	return result
}

// ReadWorkspaceFile serves bounded previews of regular files within the assigned root.
func (s *Service) ReadWorkspaceFile(ctx context.Context, id string, access biz.WorkspaceAccess) (_ biz.WorkspaceFile, err error) {
	root, onlyFile, err := s.workspaceRoot(ctx, id, access.GrantID)
	if err != nil {
		return biz.WorkspaceFile{}, err
	}
	defer closeWorkspaceResource(root, &err)
	relative, err := relativeWorkspacePath(root, access.Path)
	if err != nil {
		return biz.WorkspaceFile{}, err
	}
	if relative == "." || (onlyFile != "" && onlyFile != relative) {
		return biz.WorkspaceFile{}, errs.ErrInvalidArgument
	}
	return readWorkspacePreview(root, relative, onlyFile != "")
}

func relativeWorkspacePath(root *os.Root, value string) (string, error) {
	if filepath.IsAbs(value) {
		canonical, err := filepath.EvalSymlinks(root.Name())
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

func readWorkspacePreview(root *os.Root, relative string, exactFile bool) (_ biz.WorkspaceFile, err error) {
	flags := os.O_RDONLY | unix.O_NONBLOCK
	if exactFile {
		flags |= unix.O_NOFOLLOW
	}
	f, err := root.OpenFile(filepath.FromSlash(relative), flags, 0)
	if err != nil {
		return biz.WorkspaceFile{}, fmt.Errorf("open workspace file: %w", err)
	}
	defer closeWorkspaceResource(f, &err)
	info, err := f.Stat()
	if err != nil {
		return biz.WorkspaceFile{}, fmt.Errorf("stat workspace file: %w", err)
	}
	if !info.Mode().IsRegular() {
		return biz.WorkspaceFile{}, fmt.Errorf("preview requires a regular file: %w", errs.ErrInvalidArgument)
	}
	return workspacePreviewContents(bufio.NewReader(f), relative)
}

func workspacePreviewContents(reader *bufio.Reader, name string) (biz.WorkspaceFile, error) {
	prefix, err := reader.Peek(512)
	if err != nil && !errors.Is(err, io.EOF) {
		return biz.WorkspaceFile{}, fmt.Errorf("detect workspace preview type: %w", err)
	}
	mimeType, binary := previewMIME(prefix, name)
	limit := maxTextPreviewBytes
	if binary {
		limit = maxPreviewBytes
	}
	content, err := io.ReadAll(io.LimitReader(reader, int64(limit)+1))
	if err != nil {
		return biz.WorkspaceFile{}, fmt.Errorf("read workspace file: %w", err)
	}
	truncated := len(content) > limit
	if binary && truncated {
		return biz.WorkspaceFile{}, fmt.Errorf("preview requires images and PDFs up to 10 MiB: %w", errs.ErrInvalidArgument)
	}
	if truncated {
		content = completeUTF8Prefix(content[:limit])
	}
	if !binary && (bytes.ContainsRune(content, 0) || !utf8.Valid(content)) {
		return biz.WorkspaceFile{}, fmt.Errorf("preview requires an image, a PDF or UTF-8 text: %w", errs.ErrInvalidArgument)
	}
	return biz.WorkspaceFile{Path: name, MIMEType: mimeType, Content: content, Truncated: truncated}, nil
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

func closeWorkspaceResource(resource io.Closer, err *error) {
	if closeErr := resource.Close(); closeErr != nil {
		*err = errors.Join(*err, fmt.Errorf("close workspace preview resource: %w", closeErr))
	}
}

func previewMIME(data []byte, name string) (mimeType string, binary bool) {
	mimeType = http.DetectContentType(data)
	switch mimeType {
	case "image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "application/pdf":
		return mimeType, true
	}
	switch strings.ToLower(path.Ext(name)) {
	case ".html", ".htm":
		return "text/html", false
	default:
		return "text/plain", false
	}
}

func (s *Service) workspaceRoot(ctx context.Context, id, grantID string) (*os.Root, string, error) {
	if grantID != "" {
		return s.grantedWorkspace(ctx, id, grantID)
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return nil, "", err
	}
	session, err := s.agents.Get(ctx, row.SessionID)
	if err != nil {
		return nil, "", fmt.Errorf("read conversation workspace: %w", err)
	}
	if !filepath.IsAbs(session.Cwd) {
		return nil, "", fmt.Errorf("conversation has no working directory: %w", errs.ErrInvalidArgument)
	}
	root, err := os.OpenRoot(session.Cwd)
	if err != nil {
		return nil, "", fmt.Errorf("open conversation workspace: %w", err)
	}
	return root, "", nil
}
