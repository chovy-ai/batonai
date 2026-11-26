// Package repo resolves local Git remotes and validates GitHub repository queries.
package repo

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
)

// ValidateRepoRef normalizes and validates a GitHub repository reference.
func ValidateRepoRef(ref contract.RepoRef) (contract.RepoRef, error) {
	host, err := ValidateHost(ref.Host)
	if err != nil {
		return contract.RepoRef{}, contract.ErrInvalidRepoRef
	}
	owner := strings.TrimSpace(ref.Owner)
	name := strings.TrimSuffix(strings.TrimSpace(ref.Repo), ".git")
	if !isValidSlugSegment(owner) || !isValidSlugSegment(name) {
		return contract.RepoRef{}, contract.ErrInvalidRepoRef
	}
	return contract.RepoRef{
		Host:  host,
		Owner: owner,
		Repo:  name,
	}, nil
}

// ValidateHost normalizes a GitHub hostname (defaulting to github.com) and rejects malformed hosts.
func ValidateHost(raw string) (string, error) {
	host := strings.ToLower(strings.TrimSpace(raw))
	if host == "" {
		return contract.DefaultHost, nil
	}
	if strings.ContainsAny(host, "/\\ \t\r\n@?") {
		return "", contract.ErrInvalidInput
	}
	return host, nil
}

// ParseGitRemoteURL extracts a GitHub RepoRef from SSH, SCP-style, HTTPS, HTTP, or git:// remote URLs.
func ParseGitRemoteURL(rawURL string) (contract.RepoRef, bool) {
	raw := strings.TrimSpace(rawURL)
	if raw == "" {
		return contract.RepoRef{}, false
	}
	if strings.Contains(raw, "://") {
		return parseSchemeRemoteURL(raw)
	}
	return parseSCPRemoteURL(raw)
}

func parseSchemeRemoteURL(raw string) (contract.RepoRef, bool) {
	parsed, err := url.Parse(raw)
	if err != nil {
		return contract.RepoRef{}, false
	}
	switch strings.ToLower(parsed.Scheme) {
	case "https", "http", "ssh", "git":
	default:
		return contract.RepoRef{}, false
	}
	host := strings.ToLower(strings.TrimSpace(parsed.Hostname()))
	return parseOwnerRepoPath(host, parsed.Path)
}

func parseSCPRemoteURL(raw string) (contract.RepoRef, bool) {
	colon := strings.IndexByte(raw, ':')
	if colon <= 0 {
		return contract.RepoRef{}, false
	}
	hostPart := raw[:colon]
	if at := strings.LastIndexByte(hostPart, '@'); at >= 0 {
		hostPart = hostPart[at+1:]
	}
	host := strings.ToLower(strings.TrimSpace(hostPart))
	return parseOwnerRepoPath(host, raw[colon+1:])
}

func parseOwnerRepoPath(host, rawPath string) (contract.RepoRef, bool) {
	if host == "" || strings.ContainsAny(host, "/\\ \t") {
		return contract.RepoRef{}, false
	}
	cleaned := strings.Trim(strings.TrimSpace(rawPath), "/")
	parts := strings.Split(cleaned, "/")
	if len(parts) != 2 {
		return contract.RepoRef{}, false
	}
	ref, err := ValidateRepoRef(contract.RepoRef{
		Host:  host,
		Owner: parts[0],
		Repo:  strings.TrimSuffix(parts[1], ".git"),
	})
	if err != nil {
		return contract.RepoRef{}, false
	}
	return ref, true
}

func isValidSlugSegment(seg string) bool {
	if seg == "" || seg == "." || seg == ".." {
		return false
	}
	if strings.ContainsAny(seg, "/\\ \t\r\n?#") {
		return false
	}
	return true
}

// ValidatePageInput validates optional pagination parameters.
func ValidatePageInput(page contract.PageInput) error {
	if page.Page < 0 || page.PerPage < 0 || page.PerPage > 100 {
		return fmt.Errorf("%w: page must be >= 0 and per_page must be in [0, 100]", contract.ErrInvalidInput)
	}
	return nil
}
