package ghissue

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
)

type stubIssueGateway struct {
	created contract.CreateIssueInput
}

func (g *stubIssueGateway) ListIssues(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ *contract.ListIssueFilter) (contract.GitHubIssuePage, error) {
	return contract.GitHubIssuePage{}, nil
}

func (g *stubIssueGateway) GetIssue(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int) (contract.GitHubIssue, error) {
	return contract.GitHubIssue{Number: number}, nil
}

func (g *stubIssueGateway) ListIssueComments(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ contract.PageInput) (contract.CommentPage, error) {
	return contract.CommentPage{}, nil
}

func (g *stubIssueGateway) CreateIssue(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, input *contract.CreateIssueInput) (contract.GitHubIssue, error) {
	g.created = *input
	return contract.GitHubIssue{Number: 7, Title: input.Title}, nil
}

func (g *stubIssueGateway) UpdateIssue(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int, _ contract.UpdateIssuePatch) (contract.GitHubIssue, error) {
	return contract.GitHubIssue{Number: number}, nil
}

func (g *stubIssueGateway) SetIssueLabels(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ []string) ([]contract.Label, error) {
	return nil, nil
}

func (g *stubIssueGateway) SetIssueAssignees(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ []string) ([]contract.User, error) {
	return nil, nil
}

func (g *stubIssueGateway) CreateIssueComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, body string) (contract.Comment, error) {
	return contract.Comment{ID: 1, Body: body}, nil
}

func (g *stubIssueGateway) UpdateIssueComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, commentID int64, body string) (contract.Comment, error) {
	return contract.Comment{ID: commentID, Body: body}, nil
}

func (g *stubIssueGateway) DeleteIssueComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int64) error {
	return nil
}

func TestIssueManagerValidation(t *testing.T) {
	t.Parallel()

	gw := &stubIssueGateway{}
	mgr := NewManager(gw)
	ref := contract.RepoRef{Owner: "org", Repo: "app"}
	acct := contract.AccountSelector{}

	if _, err := mgr.CreateIssue(t.Context(), ref, acct, &contract.CreateIssueInput{Title: "   "}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for blank title, got %v", err)
	}
	if _, err := mgr.GetIssue(t.Context(), ref, acct, 0); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for number 0, got %v", err)
	}
	badStatus := contract.IssueStatus("merged")
	if _, err := mgr.UpdateIssue(t.Context(), ref, acct, 1, contract.UpdateIssuePatch{Status: &badStatus}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for bad status, got %v", err)
	}
	if _, err := mgr.CreateIssueComment(t.Context(), ref, acct, 1, " "); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for blank comment, got %v", err)
	}

	got, err := mgr.CreateIssue(t.Context(), ref, acct, &contract.CreateIssueInput{Title: "  Fix crash  "})
	if err != nil || got.Number != 7 || gw.created.Title != "Fix crash" {
		t.Fatalf("CreateIssue unexpected: got=%+v created=%+v err=%v", got, gw.created, err)
	}
}
