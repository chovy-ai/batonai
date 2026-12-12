package store

import (
	"net/url"
	"slices"
	"strings"
)

// Remote describes one named Git remote read from a repository config.
type Remote struct {
	Name string
	URL  string
}

// ResolveGitHubRepoOwner picks the canonical GitHub repository owner_id ("github.com/<owner>/<repo>")
// from a repository's remotes (§5.1.1). It prefers "origin"; if "origin" is absent or not GitHub,
// it checks remaining remotes in alphabetical order. Returns "" if no GitHub remote exists.
func ResolveGitHubRepoOwner(remotes []Remote) string {
	for _, r := range remotes {
		if r.Name == "origin" {
			if id := NormalizeGitHubRemoteURL(r.URL); id != "" {
				return id
			}
		}
	}
	sorted := slices.Clone(remotes)
	slices.SortFunc(sorted, func(a, b Remote) int {
		return strings.Compare(a.Name, b.Name)
	})
	for _, r := range sorted {
		if r.Name == "origin" {
			continue
		}
		if id := NormalizeGitHubRemoteURL(r.URL); id != "" {
			return id
		}
	}
	return ""
}

// NormalizeGitHubRemoteURL converts a GitHub SSH or HTTPS remote URL into "github.com/<owner>/<repo>".
// Returns "" for non-GitHub URLs or malformed paths.
func NormalizeGitHubRemoteURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	var host, path string
	switch {
	case strings.Contains(raw, "://"):
		u, err := url.Parse(raw)
		if err != nil {
			return ""
		}
		host = strings.ToLower(u.Hostname())
		path = u.Path
	default:
		// SCP-like SSH syntax: git@github.com:owner/repo.git
		at := strings.IndexByte(raw, '@')
		colon := strings.IndexByte(raw, ':')
		if colon <= 0 || (at >= 0 && colon < at) {
			return ""
		}
		hostPart := raw[:colon]
		if at >= 0 {
			hostPart = raw[at+1 : colon]
		}
		host = strings.ToLower(strings.TrimSpace(hostPart))
		path = raw[colon+1:]
	}
	if host != "github.com" {
		return ""
	}
	path = strings.Trim(path, "/")
	path = strings.TrimSuffix(path, ".git")
	path = strings.TrimSuffix(path, "/")
	parts := strings.Split(path, "/")
	if len(parts) != 2 {
		return ""
	}
	owner := strings.ToLower(strings.TrimSpace(parts[0]))
	repo := strings.ToLower(strings.TrimSpace(parts[1]))
	if !validRepoSegment(owner) || !validRepoSegment(repo) {
		return ""
	}
	return "github.com/" + owner + "/" + repo
}

func validRepoSegment(seg string) bool {
	if seg == "" || seg == "." || seg == ".." {
		return false
	}
	for i := 0; i < len(seg); i++ {
		c := seg[i]
		ok := (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.'
		if !ok {
			return false
		}
	}
	return true
}
