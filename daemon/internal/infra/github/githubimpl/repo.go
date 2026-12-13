package githubimpl

import (
	"bytes"
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

const acceptRaw = "application/vnd.github.raw+json"

func repoPath(ref github.RepoRef, suffix string) string {
	return fmt.Sprintf("/repos/%s/%s%s", url.PathEscape(ref.Owner), url.PathEscape(ref.Repo), suffix)
}

// GetRepo fetches repository metadata and the authenticated user's permissions.
func (s *Service) GetRepo(ctx context.Context, ref github.RepoRef, acct github.AccountSelector) (github.Repo, error) {
	var raw restRepo
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, ""), nil, nil, acceptJSON, &raw); err != nil {
		return github.Repo{}, err
	}
	return mapRESTRepo(normalizeHost(ref.Host), &raw), nil
}

// ListRepoLabels lists labels configured on a repository.
func (s *Service) ListRepoLabels(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, page github.PageInput) (github.LabelPage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, page)
	var raw []restLabel
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, "/labels"), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.LabelPage{}, err
	}
	labels := make([]github.Label, 0, len(raw))
	for _, item := range raw {
		labels = append(labels, mapRESTLabel(item))
	}
	return github.LabelPage{
		Labels:   labels,
		PageInfo: parsePageInfoFromLink(header, curPage),
	}, nil
}

// ListRepoMilestones lists milestones configured on a repository.
func (s *Service) ListRepoMilestones(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, status string, page github.PageInput) (github.MilestonePage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, page)
	if st := strings.TrimSpace(status); st != "" {
		q.Set("state", st)
	}
	var raw []restMilestone
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, "/milestones"), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.MilestonePage{}, err
	}
	milestones := make([]github.Milestone, 0, len(raw))
	for i := range raw {
		milestones = append(milestones, mapRESTMilestone(&raw[i]))
	}
	return github.MilestonePage{
		Milestones: milestones,
		PageInfo:   parsePageInfoFromLink(header, curPage),
	}, nil
}

// GetRepoFileContent fetches UTF-8 file content at a specific commit SHA or branch ref.
func (s *Service) GetRepoFileContent(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, gitRef, filePath string, maxBytes int) (github.RepoFileContent, error) {
	if maxBytes <= 0 {
		maxBytes = defaultMaxFileContentBytes
	}
	if maxBytes > maxFileContentBytes {
		maxBytes = maxFileContentBytes
	}
	cleanPath := strings.TrimPrefix(strings.TrimSpace(filePath), "/")
	q := url.Values{}
	if trimmedRef := strings.TrimSpace(gitRef); trimmedRef != "" {
		q.Set("ref", trimmedRef)
	}
	endpointPath := repoPath(ref, "/contents/"+escapeBranchPath(cleanPath))
	if len(q) > 0 {
		endpointPath += "?" + q.Encode()
	}
	data, truncated, err := s.doRawDownload(ctx, s.httpClient, ref.Host, acct, endpointPath, acceptRaw, maxBytes, false)
	if err != nil {
		return github.RepoFileContent{}, err
	}
	isBinary := bytes.IndexByte(data, 0) >= 0 || !utf8.Valid(data)
	content := ""
	if !isBinary {
		content = string(data)
	}
	return github.RepoFileContent{
		Path:      cleanPath,
		Ref:       strings.TrimSpace(gitRef),
		Content:   content,
		IsBinary:  isBinary,
		Truncated: truncated,
		ByteSize:  int64(len(data)),
	}, nil
}

type restUser struct {
	Login     string `json:"login"`
	AvatarURL string `json:"avatar_url"`
	HTMLURL   string `json:"html_url"`
	Type      string `json:"type"`
}

type restLabel struct {
	Name        string `json:"name"`
	Color       string `json:"color"`
	Description string `json:"description"`
}

type restMilestone struct {
	Number      int        `json:"number"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	State       string     `json:"state"`
	DueOn       *time.Time `json:"due_on"`
}

type restRepo struct {
	NodeID           string `json:"node_id"`
	Name             string `json:"name"`
	FullName         string `json:"full_name"`
	HTMLURL          string `json:"html_url"`
	Description      string `json:"description"`
	DefaultBranch    string `json:"default_branch"`
	Private          bool   `json:"private"`
	Archived         bool   `json:"archived"`
	AllowMergeCommit bool   `json:"allow_merge_commit"`
	AllowSquashMerge bool   `json:"allow_squash_merge"`
	AllowRebaseMerge bool   `json:"allow_rebase_merge"`
	AllowAutoMerge   bool   `json:"allow_auto_merge"`
	Owner            struct {
		Login string `json:"login"`
	} `json:"owner"`
	Permissions struct {
		Admin    bool `json:"admin"`
		Maintain bool `json:"maintain"`
		Push     bool `json:"push"`
		Triage   bool `json:"triage"`
		Pull     bool `json:"pull"`
	} `json:"permissions"`
}

type restComment struct {
	ID        int64     `json:"id"`
	NodeID    string    `json:"node_id"`
	User      *restUser `json:"user"`
	Body      string    `json:"body"`
	HTMLURL   string    `json:"html_url"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func mapRESTUser(u *restUser) github.User {
	if u == nil {
		return github.User{}
	}
	return github.User{
		Login:     u.Login,
		AvatarURL: u.AvatarURL,
		HTMLURL:   u.HTMLURL,
		Type:      strings.ToLower(u.Type),
	}
}

func mapRESTLabel(l restLabel) github.Label {
	return github.Label{
		Name:        l.Name,
		Color:       l.Color,
		Description: l.Description,
	}
}

func mapRESTMilestone(m *restMilestone) github.Milestone {
	return github.Milestone{
		Number:      m.Number,
		Title:       m.Title,
		Description: m.Description,
		Status:      strings.ToLower(m.State),
		DueAt:       m.DueOn,
	}
}

func mapRESTRepo(host string, r *restRepo) github.Repo {
	perms := github.RepoPermissions{
		Admin:    r.Permissions.Admin,
		Maintain: r.Permissions.Maintain,
		Push:     r.Permissions.Push,
		Triage:   r.Permissions.Triage,
		Pull:     r.Permissions.Pull,
	}
	return github.Repo{
		Host:               host,
		Owner:              r.Owner.Login,
		Name:               r.Name,
		FullName:           r.FullName,
		NativeRef:          r.NodeID,
		HTMLURL:            r.HTMLURL,
		Description:        r.Description,
		DefaultBranch:      r.DefaultBranch,
		IsPrivate:          r.Private,
		IsArchived:         r.Archived,
		Permissions:        perms,
		MergeCommitAllowed: r.AllowMergeCommit,
		SquashMergeAllowed: r.AllowSquashMerge,
		RebaseMergeAllowed: r.AllowRebaseMerge,
		AutoMergeAllowed:   r.AllowAutoMerge,
		ViewerPermission:   viewerPermissionFromPerms(perms),
	}
}

func viewerPermissionFromPerms(p github.RepoPermissions) string {
	switch {
	case p.Admin:
		return "admin"
	case p.Maintain:
		return "maintain"
	case p.Push:
		return "write"
	case p.Triage:
		return "triage"
	case p.Pull:
		return "read"
	default:
		return ""
	}
}

func mapRESTComment(c *restComment) github.Comment {
	return github.Comment{
		ID:        c.ID,
		NativeRef: c.NodeID,
		Author:    mapRESTUser(c.User),
		Body:      c.Body,
		HTMLURL:   c.HTMLURL,
		CreatedAt: c.CreatedAt,
		UpdatedAt: c.UpdatedAt,
	}
}
