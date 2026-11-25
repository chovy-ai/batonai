// Package workspacefs adapts local filesystem browsing, inode identity checks, MIME sniffing, and project icons.
package workspacefs

import (
	"bytes"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"
	"unicode/utf8"

	"golang.org/x/sys/unix"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/workspace"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	maxProjectIconBytes = 64 * 1024
	projectIconCacheTTL = 60 * time.Second
	maxWorkspaceApps    = 12
	pngMagic            = "\x89PNG\r\n\x1a\n"
)

// LocalFS implements workspace.FS and workspace.IconReader against the host filesystem.
type LocalFS struct {
	paths home.Paths
	icons sync.Map
}

var (
	_ workspace.FS         = (*LocalFS)(nil)
	_ workspace.IconReader = (*LocalFS)(nil)
)

// New constructs a LocalFS bound to the daemon home paths.
func New(paths home.Paths) *LocalFS {
	return &LocalFS{paths: paths}
}

// CanonicalPath resolves symlinks for root paths.
func (l *LocalFS) CanonicalPath(target string) (string, error) {
	resolved, err := filepath.EvalSymlinks(target)
	if err != nil {
		return "", fmt.Errorf("resolve canonical path: %w", err)
	}
	return resolved, nil
}

// ResolveSelection validates a desktop-selected file or folder and records its root inode identity.
func (l *LocalFS) ResolveSelection(target, kind string) (workspace.SelectionResult, error) {
	if !filepath.IsAbs(target) {
		return workspace.SelectionResult{}, errs.ErrInvalidArgument
	}
	canonical, err := filepath.EvalSymlinks(target)
	if err != nil {
		return workspace.SelectionResult{}, fmt.Errorf("resolve selected preview path: %w", err)
	}
	info, err := os.Stat(canonical)
	if err != nil {
		return workspace.SelectionResult{}, fmt.Errorf("stat selected preview path: %w", err)
	}
	var rootPath, fileName string
	switch {
	case kind == "directory" && info.IsDir():
		rootPath, fileName = canonical, ""
	case kind == "file" && info.Mode().IsRegular():
		rootPath, fileName = filepath.Dir(canonical), filepath.Base(canonical)
	default:
		return workspace.SelectionResult{}, errs.ErrInvalidArgument
	}
	identity, err := workspaceRootIdentity(rootPath)
	if err != nil {
		return workspace.SelectionResult{}, err
	}
	return workspace.SelectionResult{RootPath: rootPath, FileName: fileName, RootIdentity: identity}, nil
}

// ReadDir lists directory entries inside an os.Root, validating rootIdentity when set.
func (l *LocalFS) ReadDir(rootPath, rootIdentity, relative string) (_ []workspace.DirEntry, err error) {
	root, err := openCheckedRoot(rootPath, rootIdentity)
	if err != nil {
		return nil, err
	}
	defer closeResource(root, &err)
	entries, err := fs.ReadDir(root.FS(), relative)
	if err != nil {
		return nil, fmt.Errorf("read directory entries: %w", err)
	}
	out := make([]workspace.DirEntry, 0, len(entries))
	for _, entry := range entries {
		out = append(out, workspace.DirEntry{
			Name:      entry.Name(),
			IsDir:     entry.IsDir(),
			IsRegular: entry.Type().IsRegular(),
		})
	}
	return out, nil
}

// OpenPreviewFile opens a regular file inside rootPath with non-blocking (and optional no-follow) flags.
func (l *LocalFS) OpenPreviewFile(rootPath, rootIdentity, relative string, exactFile bool) (io.ReadCloser, error) {
	root, err := openCheckedRoot(rootPath, rootIdentity)
	if err != nil {
		return nil, err
	}
	flags := os.O_RDONLY | unix.O_NONBLOCK
	if exactFile {
		flags |= unix.O_NOFOLLOW
	}
	file, err := root.OpenFile(filepath.FromSlash(relative), flags, 0)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("open preview file: %w", err), root.Close())
	}
	info, err := file.Stat()
	if err != nil {
		return nil, errors.Join(fmt.Errorf("stat workspace file: %w", err), file.Close(), root.Close())
	}
	if !info.Mode().IsRegular() {
		return nil, errors.Join(fmt.Errorf("preview requires a regular file: %w", errs.ErrInvalidArgument), file.Close(), root.Close())
	}
	return &rootedFile{file: file, root: root}, nil
}

// DetectMIME classifies a file prefix as an inline binary preview (image/PDF) or UTF-8 text.
func (l *LocalFS) DetectMIME(prefix []byte, name string) (mimeType string, binary bool) {
	mimeType = http.DetectContentType(prefix)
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

// HasResource checks whether relative exists as kind inside rootPath while verifying rootIdentity.
func (l *LocalFS) HasResource(rootPath, rootIdentity, relative, kind string, exactFile bool) (found, denied bool, err error) {
	root, denied, err := openResourceRoot(rootPath, rootIdentity)
	if err != nil || denied || root == nil {
		return false, denied, err
	}
	defer closeResource(root, &err)
	info, err := statResource(root, filepath.FromSlash(relative), exactFile)
	if errors.Is(err, fs.ErrNotExist) || errors.Is(err, syscall.ENOTDIR) {
		return false, false, nil
	}
	if errors.Is(err, fs.ErrPermission) || errors.Is(err, syscall.EXDEV) {
		return false, true, nil
	}
	if err != nil {
		return false, false, fmt.Errorf("inspect authorized resource: %w", err)
	}
	match := (kind == "directory" && info.IsDir()) || (kind == "file" && info.Mode().IsRegular())
	return match, false, nil
}

func openResourceRoot(rootPath, rootIdentity string) (*os.Root, bool, error) {
	root, err := os.OpenRoot(rootPath)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	if errors.Is(err, fs.ErrPermission) || errors.Is(err, syscall.EXDEV) {
		return nil, true, nil
	}
	if err != nil {
		return nil, false, fmt.Errorf("open authorized workspace: %w", err)
	}
	if rootIdentity == "" {
		return root, false, nil
	}
	idErr := matchWorkspaceIdentity(root, rootIdentity)
	if idErr == nil {
		return root, false, nil
	}
	closeErr := root.Close()
	if closeErr != nil {
		closeErr = fmt.Errorf("close workspace root: %w", closeErr)
	}
	if errors.Is(idErr, errs.ErrInvalidArgument) || errors.Is(idErr, fs.ErrPermission) {
		return nil, true, closeErr
	}
	return nil, false, errors.Join(idErr, closeErr)
}

func statResource(root *os.Root, rel string, exactFile bool) (fs.FileInfo, error) {
	var (
		info fs.FileInfo
		err  error
	)
	if exactFile {
		info, err = root.Lstat(rel)
	} else {
		info, err = root.Stat(rel)
	}
	if err != nil {
		return nil, fmt.Errorf("stat resource: %w", err)
	}
	return info, nil
}

// ListTopLevelDirs reads non-hidden top-level project folders up to maxEntries.
func (l *LocalFS) ListTopLevelDirs(rootPath string, maxEntries int) (_ []string, incomplete bool, err error) {
	root, err := os.OpenRoot(rootPath)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, fmt.Errorf("open conversation directory for project lookup: %w", err)
	}
	defer closeResource(root, &err)
	file, err := root.Open(".")
	if err != nil {
		return nil, false, fmt.Errorf("open conversation project list: %w", err)
	}
	defer closeResource(file, &err)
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

// DefaultWorkspaceDir ensures and canonicalizes the daemon default unassigned workspace directory.
func (l *LocalFS) DefaultWorkspaceDir() (string, error) {
	dir, err := l.paths.DefaultWorkspace()
	if err != nil {
		return "", fmt.Errorf("prepare default workspace: %w", err)
	}
	resolved, err := filepath.EvalSymlinks(dir)
	if err != nil {
		return "", fmt.Errorf("resolve default workspace: %w", err)
	}
	return resolved, nil
}

// ResolveProjectDir validates and canonicalizes an existing absolute directory path.
func (l *LocalFS) ResolveProjectDir(target string) (string, error) {
	if !filepath.IsAbs(target) {
		return "", errs.ErrInvalidArgument
	}
	resolved, err := filepath.EvalSymlinks(target)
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

type cachedProjectIcon struct {
	dataURL   string
	checkedAt time.Time
}

// ResolveIconDataURL probes well-known repo icon paths inside projectDir with a 60-second cache.
func (l *LocalFS) ResolveIconDataURL(projectDir string, now time.Time) string {
	if projectDir == "" {
		return ""
	}
	if raw, ok := l.icons.Load(projectDir); ok {
		if entry, valid := raw.(cachedProjectIcon); valid && now.Sub(entry.checkedAt) < projectIconCacheTTL {
			return entry.dataURL
		}
	}
	dataURL := probeProjectIcon(projectDir)
	l.icons.Store(projectDir, cachedProjectIcon{dataURL: dataURL, checkedAt: now})
	return dataURL
}

type rootedFile struct {
	file *os.File
	root *os.Root
}

func (r *rootedFile) Read(p []byte) (int, error) {
	n, err := r.file.Read(p)
	if errors.Is(err, io.EOF) {
		return n, io.EOF
	}
	if err != nil {
		return n, fmt.Errorf("read rooted file: %w", err)
	}
	return n, nil
}

func (r *rootedFile) Close() error {
	return errors.Join(r.file.Close(), r.root.Close())
}

func openCheckedRoot(rootPath, rootIdentity string) (*os.Root, error) {
	root, err := os.OpenRoot(rootPath)
	if err != nil {
		return nil, fmt.Errorf("open workspace directory: %w", err)
	}
	if rootIdentity != "" {
		if err := matchWorkspaceIdentity(root, rootIdentity); err != nil {
			return nil, errors.Join(err, root.Close())
		}
	}
	return root, nil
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

func closeResource(resource io.Closer, err *error) {
	if closeErr := resource.Close(); closeErr != nil {
		*err = errors.Join(*err, fmt.Errorf("close workspace preview resource: %w", closeErr))
	}
}

func rootIconCandidates() []string {
	return []string{
		"icon.svg", "icon.png", "favicon.svg", "favicon.png",
		"public/favicon.svg", "public/favicon.png", "public/icon.svg", "public/icon.png",
		"assets/icon.svg", "assets/icon.png", "app/icon.svg", "app/icon.png",
		"src/app/icon.svg", "src/app/icon.png",
	}
}

func appIconSubpaths() []string {
	return []string{
		"public/favicon.svg", "public/favicon.png", "public/icon.svg", "public/icon.png",
		"src/app/icon.svg", "src/app/icon.png", "resources/icon.svg", "resources/icon.png",
	}
}

func probeProjectIcon(projectDir string) string {
	resolvedRoot, err := filepath.EvalSymlinks(projectDir)
	if err != nil {
		return ""
	}
	for _, rel := range rootIconCandidates() {
		if url := loadIconFile(resolvedRoot, filepath.Join(resolvedRoot, rel)); url != "" {
			return url
		}
	}
	appsDir := filepath.Join(resolvedRoot, "apps")
	entries, err := os.ReadDir(appsDir)
	if err != nil {
		return ""
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)
	if len(names) > maxWorkspaceApps {
		names = names[:maxWorkspaceApps]
	}
	subpaths := appIconSubpaths()
	for _, name := range names {
		appRoot := filepath.Join(appsDir, name)
		for _, sub := range subpaths {
			if url := loadIconFile(resolvedRoot, filepath.Join(appRoot, sub)); url != "" {
				return url
			}
		}
	}
	return ""
}

func loadIconFile(resolvedRoot, candidate string) string {
	resolved, err := filepath.EvalSymlinks(candidate)
	if err != nil {
		return ""
	}
	rel, err := filepath.Rel(resolvedRoot, resolved)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return ""
	}
	info, err := os.Stat(resolved)
	if err != nil || !info.Mode().IsRegular() || info.Size() <= 0 || info.Size() > maxProjectIconBytes {
		return ""
	}
	data, err := os.ReadFile(resolved)
	if err != nil || len(data) == 0 || len(data) > maxProjectIconBytes {
		return ""
	}
	ext := strings.ToLower(filepath.Ext(resolved))
	switch ext {
	case ".svg":
		lower := bytes.ToLower(data)
		if !bytes.Contains(lower, []byte("<svg")) || bytes.Contains(lower, []byte("<script")) {
			return ""
		}
		return "data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString(data)
	case ".png":
		if !bytes.HasPrefix(data, []byte(pngMagic)) {
			return ""
		}
		return "data:image/png;base64," + base64.StdEncoding.EncodeToString(data)
	default:
		return ""
	}
}
