// Package ghissue validates and orchestrates GitHub issue read and write operations.
package ghissue

import (
	"context"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizrepo "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/repo"
)

// Gateway wraps GitHub issue APIs provided by the data layer.
type Gateway interface {
	ListIssues(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, filter *contract.ListIssueFilter) (contract.GitHubIssuePage, error)
	GetIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.GitHubIssue, error)
	ListIssueComments(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.CommentPage, error)
	CreateIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input *contract.CreateIssueInput) (contract.GitHubIssue, error)
	UpdateIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, patch contract.UpdateIssuePatch) (contract.GitHubIssue, error)
	SetIssueLabels(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, labels []string) ([]contract.Label, error)
	SetIssueAssignees(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, assignees []string) ([]contract.User, error)
	CreateIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, body string) (contract.Comment, error)
	UpdateIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64, body string) (contract.Comment, error)
	DeleteIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64) error
}

// Manager implements contract.IssueService.
type Manager struct {
	gateway Gateway
}

var _ contract.IssueService = (*Manager)(nil)

// NewManager constructs a GitHub issue Manager.
func NewManager(gateway Gateway) *Manager {
	return &Manager{gateway: gateway}
}

// ListIssues lists GitHub issues in a repository.
func (m *Manager) ListIssues(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, filter *contract.ListIssueFilter) (contract.GitHubIssuePage, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.GitHubIssuePage{}, fmt.Errorf("validate repo ref: %w", err)
	}
	var normFilter contract.ListIssueFilter
	if filter != nil {
		normFilter = *filter
	}
	if err := validateIssueFilter(&normFilter); err != nil {
		return contract.GitHubIssuePage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListIssues(ctx, norm, acct, &normFilter)
	if err != nil {
		return contract.GitHubIssuePage{}, fmt.Errorf("list github issues: %w", err)
	}
	return out, nil
}

// GetIssue fetches a single GitHub issue by number.
func (m *Manager) GetIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.GitHubIssue, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.GitHubIssue{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return contract.GitHubIssue{}, fmt.Errorf("%w: issue number must be positive", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.GetIssue(ctx, norm, acct, number)
	if err != nil {
		return contract.GitHubIssue{}, fmt.Errorf("get github issue: %w", err)
	}
	return out, nil
}

// ListIssueComments lists comments on a GitHub issue.
func (m *Manager) ListIssueComments(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.CommentPage, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.CommentPage{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return contract.CommentPage{}, fmt.Errorf("%w: issue number must be positive", contract.ErrInvalidInput)
	}
	if err := bizrepo.ValidatePageInput(page); err != nil {
		return contract.CommentPage{}, fmt.Errorf("validate page input: %w", err)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListIssueComments(ctx, norm, acct, number, page)
	if err != nil {
		return contract.CommentPage{}, fmt.Errorf("list github issue comments: %w", err)
	}
	return out, nil
}

// CreateIssue creates a new GitHub issue.
func (m *Manager) CreateIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input *contract.CreateIssueInput) (contract.GitHubIssue, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.GitHubIssue{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if input == nil {
		return contract.GitHubIssue{}, fmt.Errorf("%w: input is required", contract.ErrInvalidInput)
	}
	normInput := *input
	normInput.Title = strings.TrimSpace(normInput.Title)
	if normInput.Title == "" {
		return contract.GitHubIssue{}, fmt.Errorf("%w: title is required", contract.ErrInvalidInput)
	}
	if normInput.Milestone != nil && *normInput.Milestone <= 0 {
		return contract.GitHubIssue{}, fmt.Errorf("%w: milestone must be positive", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.CreateIssue(ctx, norm, acct, &normInput)
	if err != nil {
		return contract.GitHubIssue{}, fmt.Errorf("create github issue: %w", err)
	}
	return out, nil
}

// UpdateIssue updates mutable fields on an existing GitHub issue.
func (m *Manager) UpdateIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, patch contract.UpdateIssuePatch) (contract.GitHubIssue, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.GitHubIssue{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return contract.GitHubIssue{}, fmt.Errorf("%w: issue number must be positive", contract.ErrInvalidInput)
	}
	if err := validateIssuePatch(&patch); err != nil {
		return contract.GitHubIssue{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.UpdateIssue(ctx, norm, acct, number, patch)
	if err != nil {
		return contract.GitHubIssue{}, fmt.Errorf("update github issue: %w", err)
	}
	return out, nil
}

// SetIssueLabels replaces all labels on a GitHub issue.
func (m *Manager) SetIssueLabels(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, labels []string) ([]contract.Label, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return nil, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return nil, fmt.Errorf("%w: issue number must be positive", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SetIssueLabels(ctx, norm, acct, number, labels)
	if err != nil {
		return nil, fmt.Errorf("set github issue labels: %w", err)
	}
	return out, nil
}

// SetIssueAssignees replaces all assignees on a GitHub issue.
func (m *Manager) SetIssueAssignees(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, assignees []string) ([]contract.User, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return nil, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return nil, fmt.Errorf("%w: issue number must be positive", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SetIssueAssignees(ctx, norm, acct, number, assignees)
	if err != nil {
		return nil, fmt.Errorf("set github issue assignees: %w", err)
	}
	return out, nil
}

// CreateIssueComment creates a comment on a GitHub issue.
func (m *Manager) CreateIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, body string) (contract.Comment, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return contract.Comment{}, fmt.Errorf("%w: issue number must be positive", contract.ErrInvalidInput)
	}
	if strings.TrimSpace(body) == "" {
		return contract.Comment{}, fmt.Errorf("%w: comment body is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.CreateIssueComment(ctx, norm, acct, number, body)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("create github issue comment: %w", err)
	}
	return out, nil
}

// UpdateIssueComment edits an existing GitHub issue comment.
func (m *Manager) UpdateIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64, body string) (contract.Comment, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if commentID <= 0 {
		return contract.Comment{}, fmt.Errorf("%w: comment_id must be positive", contract.ErrInvalidInput)
	}
	if strings.TrimSpace(body) == "" {
		return contract.Comment{}, fmt.Errorf("%w: comment body is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.UpdateIssueComment(ctx, norm, acct, commentID, body)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("update github issue comment: %w", err)
	}
	return out, nil
}

// DeleteIssueComment deletes a GitHub issue comment.
func (m *Manager) DeleteIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64) error {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return fmt.Errorf("validate repo ref: %w", err)
	}
	if commentID <= 0 {
		return fmt.Errorf("%w: comment_id must be positive", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	if err := m.gateway.DeleteIssueComment(ctx, norm, acct, commentID); err != nil {
		return fmt.Errorf("delete github issue comment: %w", err)
	}
	return nil
}

func validateIssueFilter(f *contract.ListIssueFilter) error {
	if err := bizrepo.ValidatePageInput(f.Page); err != nil {
		return fmt.Errorf("validate page input: %w", err)
	}
	f.Status = strings.ToLower(strings.TrimSpace(f.Status))
	switch f.Status {
	case "", "open", "closed", "all":
	default:
		return fmt.Errorf("%w: invalid issue status filter %q", contract.ErrInvalidInput, f.Status)
	}
	f.Sort = strings.ToLower(strings.TrimSpace(f.Sort))
	switch f.Sort {
	case "", "created", "updated", "comments":
	default:
		return fmt.Errorf("%w: invalid issue sort %q", contract.ErrInvalidInput, f.Sort)
	}
	f.Direction = strings.ToLower(strings.TrimSpace(f.Direction))
	switch f.Direction {
	case "", "asc", "desc":
	default:
		return fmt.Errorf("%w: invalid direction %q", contract.ErrInvalidInput, f.Direction)
	}
	return nil
}

func validateIssuePatch(p *contract.UpdateIssuePatch) error {
	if p.Title != nil && strings.TrimSpace(*p.Title) == "" {
		return fmt.Errorf("%w: title cannot be empty", contract.ErrInvalidInput)
	}
	if p.Status != nil {
		st := contract.IssueStatus(strings.ToLower(strings.TrimSpace(string(*p.Status))))
		switch st {
		case contract.IssueStatusOpen, contract.IssueStatusClosed:
			*p.Status = st
		default:
			return fmt.Errorf("%w: invalid issue status %q", contract.ErrInvalidInput, st)
		}
	}
	if p.StatusReason != nil {
		reason := contract.IssueStatusReason(strings.ToLower(strings.TrimSpace(string(*p.StatusReason))))
		switch reason {
		case "", contract.IssueStatusReasonCompleted, contract.IssueStatusReasonNotPlanned:
			*p.StatusReason = reason
		default:
			return fmt.Errorf("%w: invalid issue status_reason %q", contract.ErrInvalidInput, reason)
		}
	}
	if p.Milestone != nil && *p.Milestone <= 0 {
		return fmt.Errorf("%w: milestone must be positive", contract.ErrInvalidInput)
	}
	return nil
}
