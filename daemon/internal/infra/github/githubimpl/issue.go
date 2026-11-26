package githubimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

// ListIssues lists GitHub issues in a repository, excluding pull requests returned by the REST issues endpoint.
func (s *Service) ListIssues(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, filter *github.ListIssueFilter) (github.IssuePage, error) {
	if filter == nil {
		filter = &github.ListIssueFilter{}
	}
	q := url.Values{}
	curPage := applyPageQuery(q, filter.Page)
	if st := strings.TrimSpace(filter.Status); st != "" {
		q.Set("state", st)
	}
	if len(filter.Labels) > 0 {
		q.Set("labels", strings.Join(filter.Labels, ","))
	}
	if assignee := strings.TrimSpace(filter.Assignee); assignee != "" {
		q.Set("assignee", assignee)
	}
	if creator := strings.TrimSpace(filter.Creator); creator != "" {
		q.Set("creator", creator)
	}
	if milestone := strings.TrimSpace(filter.Milestone); milestone != "" {
		q.Set("milestone", milestone)
	}
	if sort := strings.TrimSpace(filter.Sort); sort != "" {
		q.Set("sort", sort)
	}
	if dir := strings.TrimSpace(filter.Direction); dir != "" {
		q.Set("direction", dir)
	}
	var raw []restIssue
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, "/issues"), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.IssuePage{}, err
	}
	host := normalizeHost(ref.Host)
	issues := make([]github.Issue, 0, len(raw))
	for i := range raw {
		if len(raw[i].PullRequest) > 0 && string(raw[i].PullRequest) != "null" {
			continue
		}
		issues = append(issues, mapRESTIssue(host, ref.Owner, ref.Repo, &raw[i]))
	}
	return github.IssuePage{
		Issues:   issues,
		PageInfo: parsePageInfoFromLink(header, curPage),
	}, nil
}

// GetIssue fetches a single GitHub issue by number.
func (s *Service) GetIssue(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (github.Issue, error) {
	var raw restIssue
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/issues/%d", number)), nil, nil, acceptJSON, &raw); err != nil {
		return github.Issue{}, err
	}
	if len(raw.PullRequest) > 0 && string(raw.PullRequest) != "null" {
		return github.Issue{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "number refers to a pull request, not a github issue"}
	}
	return mapRESTIssue(normalizeHost(ref.Host), ref.Owner, ref.Repo, &raw), nil
}

// ListIssueComments lists comments on a GitHub issue (or pull request timeline).
func (s *Service) ListIssueComments(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, page github.PageInput) (github.CommentPage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, page)
	var raw []restComment
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/issues/%d/comments", number)), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.CommentPage{}, err
	}
	comments := make([]github.Comment, 0, len(raw))
	for i := range raw {
		comments = append(comments, mapRESTComment(&raw[i]))
	}
	return github.CommentPage{
		Comments: comments,
		PageInfo: parsePageInfoFromLink(header, curPage),
	}, nil
}

// CreateIssue creates a new GitHub issue.
func (s *Service) CreateIssue(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, input *github.CreateIssueInput) (github.Issue, error) {
	if input == nil {
		input = &github.CreateIssueInput{}
	}
	body := map[string]any{
		"title": input.Title,
	}
	if input.Body != "" {
		body["body"] = input.Body
	}
	if len(input.Labels) > 0 {
		body["labels"] = input.Labels
	}
	if len(input.Assignees) > 0 {
		body["assignees"] = input.Assignees
	}
	if input.Milestone != nil {
		body["milestone"] = *input.Milestone
	}
	var raw restIssue
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, "/issues"), nil, body, acceptJSON, &raw); err != nil {
		return github.Issue{}, err
	}
	return mapRESTIssue(normalizeHost(ref.Host), ref.Owner, ref.Repo, &raw), nil
}

// UpdateIssue patches mutable fields on an existing GitHub issue.
func (s *Service) UpdateIssue(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, patch github.UpdateIssuePatch) (github.Issue, error) {
	body := make(map[string]any)
	if patch.Title != nil {
		body["title"] = *patch.Title
	}
	if patch.Body != nil {
		body["body"] = *patch.Body
	}
	if patch.Status != nil {
		body["state"] = string(*patch.Status)
	}
	if patch.StatusReason != nil {
		body["state_reason"] = string(*patch.StatusReason)
	}
	if patch.Labels != nil {
		body["labels"] = *patch.Labels
	}
	if patch.Assignees != nil {
		body["assignees"] = *patch.Assignees
	}
	if patch.ClearMilestone {
		body["milestone"] = nil
	} else if patch.Milestone != nil {
		body["milestone"] = *patch.Milestone
	}
	var raw restIssue
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPatch, repoPath(ref, fmt.Sprintf("/issues/%d", number)), nil, body, acceptJSON, &raw); err != nil {
		return github.Issue{}, err
	}
	return mapRESTIssue(normalizeHost(ref.Host), ref.Owner, ref.Repo, &raw), nil
}

// SetIssueLabels replaces all labels on a GitHub issue or pull request.
func (s *Service) SetIssueLabels(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, labels []string) ([]github.Label, error) {
	if labels == nil {
		labels = []string{}
	}
	var raw []restLabel
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPut, repoPath(ref, fmt.Sprintf("/issues/%d/labels", number)), nil, map[string]any{"labels": labels}, acceptJSON, &raw); err != nil {
		return nil, err
	}
	out := make([]github.Label, 0, len(raw))
	for _, l := range raw {
		out = append(out, mapRESTLabel(l))
	}
	return out, nil
}

// SetIssueAssignees replaces all assignees on a GitHub issue or pull request.
func (s *Service) SetIssueAssignees(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, assignees []string) ([]github.User, error) {
	if assignees == nil {
		assignees = []string{}
	}
	var raw restIssue
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPatch, repoPath(ref, fmt.Sprintf("/issues/%d", number)), nil, map[string]any{"assignees": assignees}, acceptJSON, &raw); err != nil {
		return nil, err
	}
	out := make([]github.User, 0, len(raw.Assignees))
	for i := range raw.Assignees {
		out = append(out, mapRESTUser(&raw.Assignees[i]))
	}
	return out, nil
}

// CreateIssueComment creates a comment on a GitHub issue.
func (s *Service) CreateIssueComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, body string) (github.Comment, error) {
	var raw restComment
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, fmt.Sprintf("/issues/%d/comments", number)), nil, map[string]any{"body": body}, acceptJSON, &raw); err != nil {
		return github.Comment{}, err
	}
	return mapRESTComment(&raw), nil
}

// UpdateIssueComment edits a GitHub issue comment by database ID.
func (s *Service) UpdateIssueComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, commentID int64, body string) (github.Comment, error) {
	var raw restComment
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPatch, repoPath(ref, fmt.Sprintf("/issues/comments/%d", commentID)), nil, map[string]any{"body": body}, acceptJSON, &raw); err != nil {
		return github.Comment{}, err
	}
	return mapRESTComment(&raw), nil
}

// DeleteIssueComment deletes a GitHub issue comment by database ID.
func (s *Service) DeleteIssueComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, commentID int64) error {
	_, err := s.doREST(ctx, ref.Host, acct, http.MethodDelete, repoPath(ref, fmt.Sprintf("/issues/comments/%d", commentID)), nil, nil, acceptJSON, nil)
	return err
}

type restIssue struct {
	Number      int             `json:"number"`
	NodeID      string          `json:"node_id"`
	HTMLURL     string          `json:"html_url"`
	Title       string          `json:"title"`
	Body        string          `json:"body"`
	State       string          `json:"state"`
	StateReason string          `json:"state_reason"`
	User        *restUser       `json:"user"`
	Labels      []restLabel     `json:"labels"`
	Assignees   []restUser      `json:"assignees"`
	Milestone   *restMilestone  `json:"milestone"`
	Comments    int             `json:"comments"`
	ClosedAt    *time.Time      `json:"closed_at"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"updated_at"`
	PullRequest json.RawMessage `json:"pull_request"`
}

func mapRESTIssue(host, owner, repo string, src *restIssue) github.Issue {
	issue := github.Issue{
		Host:         host,
		Owner:        owner,
		Repo:         repo,
		Number:       src.Number,
		NativeRef:    src.NodeID,
		HTMLURL:      src.HTMLURL,
		Title:        src.Title,
		Body:         src.Body,
		Author:       mapRESTUser(src.User),
		Status:       github.IssueStatus(strings.ToLower(src.State)),
		StatusReason: github.IssueStatusReason(strings.ToLower(src.StateReason)),
		CommentCount: src.Comments,
		ClosedAt:     src.ClosedAt,
		CreatedAt:    src.CreatedAt,
		UpdatedAt:    src.UpdatedAt,
	}
	for _, lbl := range src.Labels {
		issue.Labels = append(issue.Labels, mapRESTLabel(lbl))
	}
	for i := range src.Assignees {
		issue.Assignees = append(issue.Assignees, mapRESTUser(&src.Assignees[i]))
	}
	if src.Milestone != nil {
		ms := mapRESTMilestone(src.Milestone)
		issue.Milestone = &ms
	}
	return issue
}
