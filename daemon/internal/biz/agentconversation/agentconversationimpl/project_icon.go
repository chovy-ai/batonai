package agentconversationimpl

import (
	"bytes"
	"encoding/base64"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	maxProjectIconBytes = 64 * 1024
	projectIconCacheTTL = 60 * time.Second
	maxWorkspaceApps    = 12
	pngMagic            = "\x89PNG\r\n\x1a\n"
)

func rootIconCandidates() []string {
	return []string{
		"icon.svg",
		"icon.png",
		"favicon.svg",
		"favicon.png",
		"public/favicon.svg",
		"public/favicon.png",
		"public/icon.svg",
		"public/icon.png",
		"assets/icon.svg",
		"assets/icon.png",
		"app/icon.svg",
		"app/icon.png",
		"src/app/icon.svg",
		"src/app/icon.png",
	}
}

func appIconSubpaths() []string {
	return []string{
		"public/favicon.svg",
		"public/favicon.png",
		"public/icon.svg",
		"public/icon.png",
		"src/app/icon.svg",
		"src/app/icon.png",
		"resources/icon.svg",
		"resources/icon.png",
	}
}

type cachedProjectIcon struct {
	dataURL   string
	checkedAt time.Time
}

// resolveProjectIconDataURL inspects well-known repo icon paths inside projectDir
// and returns a bounded base64 data URL (SVG or PNG), or empty string if none is found.
func (s *Service) resolveProjectIconDataURL(projectDir string, now time.Time) string {
	if projectDir == "" {
		return ""
	}
	if raw, ok := s.projectIcons.Load(projectDir); ok {
		if entry, valid := raw.(cachedProjectIcon); valid && now.Sub(entry.checkedAt) < projectIconCacheTTL {
			return entry.dataURL
		}
	}
	dataURL := probeProjectIcon(projectDir)
	s.projectIcons.Store(projectDir, cachedProjectIcon{dataURL: dataURL, checkedAt: now})
	return dataURL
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
