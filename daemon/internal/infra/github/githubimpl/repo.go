package githubimpl

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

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
	NodeID        string `json:"node_id"`
	Name          string `json:"name"`
	FullName      string `json:"full_name"`
	HTMLURL       string `json:"html_url"`
	Description   string `json:"description"`
	DefaultBranch string `json:"default_branch"`
	Private       bool   `json:"private"`
	Archived      bool   `json:"archived"`
	Owner         struct {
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
	return github.Repo{
		Host:          host,
		Owner:         r.Owner.Login,
		Name:          r.Name,
		FullName:      r.FullName,
		NativeRef:     r.NodeID,
		HTMLURL:       r.HTMLURL,
		Description:   r.Description,
		DefaultBranch: r.DefaultBranch,
		IsPrivate:     r.Private,
		IsArchived:    r.Archived,
		Permissions: github.RepoPermissions{
			Admin:    r.Permissions.Admin,
			Maintain: r.Permissions.Maintain,
			Push:     r.Permissions.Push,
			Triage:   r.Permissions.Triage,
			Pull:     r.Permissions.Pull,
		},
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
