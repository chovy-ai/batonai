package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// PullRequestService serves Connect RPCs for GitHub pull requests.
type PullRequestService struct {
	prs contract.PullRequestService
}

var _ daemonv1connect.GitHubPullRequestServiceHandler = (*PullRequestService)(nil)

// NewPullRequestService constructs a GitHubPullRequestService Connect handler.
func NewPullRequestService(prs contract.PullRequestService) *PullRequestService {
	return &PullRequestService{prs: prs}
}

// Route mounts GitHubPullRequestService on the Connect mux.
func (s *PullRequestService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewGitHubPullRequestServiceHandler(s, opts...)
}

// ListGitHubPullRequests lists pull requests for a repository.
func (s *PullRequestService) ListGitHubPullRequests(ctx context.Context, req *connect.Request[v1.ListGitHubPullRequestsRequest]) (*connect.Response[v1.ListGitHubPullRequestsResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPullRequests(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), &contract.ListPRFilter{
		Status:       msg.GetStatus(),
		HeadBranch:   msg.GetHeadBranch(),
		BaseBranch:   msg.GetBaseBranch(),
		Sort:         msg.GetSort(),
		Direction:    msg.GetDirection(),
		Page:         pageInputFromProto(msg.GetPage()),
		IncludeStats: msg.GetIncludeStats(),
		Cursor:       msg.GetCursor(),
	})
	items := make([]*v1.GitHubPullRequest, 0, len(page.PullRequests))
	for i := range page.PullRequests {
		items = append(items, pullRequestToProto(&page.PullRequests[i]))
	}
	return reply.Of(ctx, &v1.ListGitHubPullRequestsResponse{
		Data: &v1.ListGitHubPullRequestsData{
			PullRequests: items,
			PageInfo:     pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// SearchGitHubPullRequests searches pull requests across repositories or by viewer involvement.
func (s *PullRequestService) SearchGitHubPullRequests(ctx context.Context, req *connect.Request[v1.SearchGitHubPullRequestsRequest]) (*connect.Response[v1.SearchGitHubPullRequestsResponse], error) {
	msg := req.Msg
	repos := make([]contract.RepoRef, 0, len(msg.GetRepos()))
	for _, r := range msg.GetRepos() {
		repos = append(repos, repoRefFromProto(r))
	}
	page, err := s.prs.SearchPullRequests(ctx, accountSelectorFromLogin(msg.GetAccountLogin()), &contract.SearchPRInput{
		Host:         msg.GetHost(),
		Repos:        repos,
		Status:       msg.GetStatus(),
		Involvement:  msg.GetInvolvement(),
		Author:       msg.GetAuthor(),
		Labels:       msg.GetLabels(),
		ReviewStatus: msg.GetReviewStatus(),
		Draft:        msg.GetDraft(),
		Query:        msg.GetQuery(),
		Sort:         msg.GetSort(),
		Direction:    msg.GetDirection(),
		IncludeStats: msg.GetIncludeStats(),
		Cursor:       msg.GetCursor(),
		Limit:        int(msg.GetLimit()),
	})
	items := make([]*v1.GitHubPullRequest, 0, len(page.PullRequests))
	for i := range page.PullRequests {
		items = append(items, pullRequestToProto(&page.PullRequests[i]))
	}
	return reply.Of(ctx, &v1.SearchGitHubPullRequestsResponse{
		Data: &v1.SearchGitHubPullRequestsData{
			PullRequests: items,
			PageInfo:     pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// FindGitHubPullRequestByBranch locates the most recently updated PR for a head branch.
func (s *PullRequestService) FindGitHubPullRequestByBranch(ctx context.Context, req *connect.Request[v1.FindGitHubPullRequestByBranchRequest]) (*connect.Response[v1.FindGitHubPullRequestByBranchResponse], error) {
	msg := req.Msg
	res, err := s.prs.FindPullRequestByBranch(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), contract.FindPRByBranchInput{
		HeadBranch: msg.GetHeadBranch(),
		BaseBranch: msg.GetBaseBranch(),
		Status:     msg.GetStatus(),
	})
	return reply.Of(ctx, &v1.FindGitHubPullRequestByBranchResponse{
		Data: &v1.FindGitHubPullRequestByBranchData{
			Found:       res.Found,
			PullRequest: pullRequestToProto(res.PullRequest),
		},
	}, err), nil
}

// GetGitHubPullRequest fetches aggregated pull request state.
func (s *PullRequestService) GetGitHubPullRequest(ctx context.Context, req *connect.Request[v1.GetGitHubPullRequestRequest]) (*connect.Response[v1.GetGitHubPullRequestResponse], error) {
	msg := req.Msg
	pr, err := s.prs.GetPullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()))
	return reply.Of(ctx, &v1.GetGitHubPullRequestResponse{
		Data: &v1.GetGitHubPullRequestData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// ListGitHubPRCommits lists commits on a pull request.
func (s *PullRequestService) ListGitHubPRCommits(ctx context.Context, req *connect.Request[v1.ListGitHubPRCommitsRequest]) (*connect.Response[v1.ListGitHubPRCommitsResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRCommits(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), pageInputFromProto(msg.GetPage()))
	commits := make([]*v1.GitHubPRCommit, 0, len(page.Commits))
	for i := range page.Commits {
		c := &page.Commits[i]
		commits = append(commits, &v1.GitHubPRCommit{
			Sha:         c.SHA,
			Message:     c.Message,
			AuthorName:  c.AuthorName,
			AuthorLogin: c.AuthorLogin,
			HtmlUrl:     c.HTMLURL,
			CommittedAt: timestampOrNil(c.CommittedAt),
		})
	}
	return reply.Of(ctx, &v1.ListGitHubPRCommitsResponse{
		Data: &v1.ListGitHubPRCommitsData{
			Commits:  commits,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubPRFiles lists modified files in a pull request.
func (s *PullRequestService) ListGitHubPRFiles(ctx context.Context, req *connect.Request[v1.ListGitHubPRFilesRequest]) (*connect.Response[v1.ListGitHubPRFilesResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRFiles(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), pageInputFromProto(msg.GetPage()))
	files := make([]*v1.GitHubPRFile, 0, len(page.Files))
	for i := range page.Files {
		f := &page.Files[i]
		files = append(files, &v1.GitHubPRFile{
			Filename:         f.Filename,
			PreviousFilename: f.PreviousFilename,
			Status:           f.Status,
			Additions:        clampInt32(f.Additions),
			Deletions:        clampInt32(f.Deletions),
			Changes:          clampInt32(f.Changes),
			Patch:            f.Patch,
		})
	}
	return reply.Of(ctx, &v1.ListGitHubPRFilesResponse{
		Data: &v1.ListGitHubPRFilesData{
			Files:    files,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// GetGitHubPRDiff fetches raw unified diff text for a pull request.
func (s *PullRequestService) GetGitHubPRDiff(ctx context.Context, req *connect.Request[v1.GetGitHubPRDiffRequest]) (*connect.Response[v1.GetGitHubPRDiffResponse], error) {
	msg := req.Msg
	diff, err := s.prs.GetPRDiff(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), int(msg.GetMaxBytes()))
	return reply.Of(ctx, &v1.GetGitHubPRDiffResponse{
		Data: &v1.GetGitHubPRDiffData{
			Diff:      diff.Diff,
			Truncated: diff.Truncated,
		},
	}, err), nil
}

// ListGitHubPRChecks lists check runs and commit statuses for a pull request head commit.
func (s *PullRequestService) ListGitHubPRChecks(ctx context.Context, req *connect.Request[v1.ListGitHubPRChecksRequest]) (*connect.Response[v1.ListGitHubPRChecksResponse], error) {
	msg := req.Msg
	summary, err := s.prs.ListPRChecks(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetHeadSha())
	checks := make([]*v1.GitHubCheckRun, 0, len(summary.Checks))
	for i := range summary.Checks {
		c := &summary.Checks[i]
		checks = append(checks, &v1.GitHubCheckRun{
			Kind:          string(c.Kind),
			NativeRef:     c.NativeRef,
			JobId:         c.JobID,
			CheckSuiteId:  c.CheckSuiteID,
			WorkflowRunId: c.WorkflowRunID,
			Name:          c.Name,
			WorkflowName:  c.WorkflowName,
			Status:        c.Status,
			Conclusion:    c.Conclusion,
			DetailsUrl:    c.DetailsURL,
			Description:   c.Description,
			IsRequired:    c.IsRequired,
			StartedAt:     timestampPtrOrNil(c.StartedAt),
			CompletedAt:   timestampPtrOrNil(c.CompletedAt),
		})
	}
	return reply.Of(ctx, &v1.ListGitHubPRChecksResponse{
		Data: &v1.ListGitHubPRChecksData{
			HeadSha:      summary.HeadSHA,
			ChecksStatus: string(summary.ChecksStatus),
			Checks:       checks,
		},
	}, err), nil
}

// GetGitHubCheckJobLog fetches tail-bounded logs for an Actions job.
func (s *PullRequestService) GetGitHubCheckJobLog(ctx context.Context, req *connect.Request[v1.GetGitHubCheckJobLogRequest]) (*connect.Response[v1.GetGitHubCheckJobLogResponse], error) {
	msg := req.Msg
	logOut, err := s.prs.GetCheckJobLog(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetJobId(), int(msg.GetMaxBytes()))
	return reply.Of(ctx, &v1.GetGitHubCheckJobLogResponse{
		Data: &v1.GetGitHubCheckJobLogData{
			JobId:     logOut.JobID,
			Content:   logOut.Content,
			Truncated: logOut.Truncated,
		},
	}, err), nil
}

// ListGitHubPRReviews lists reviews on a pull request.
func (s *PullRequestService) ListGitHubPRReviews(ctx context.Context, req *connect.Request[v1.ListGitHubPRReviewsRequest]) (*connect.Response[v1.ListGitHubPRReviewsResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRReviews(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), pageInputFromProto(msg.GetPage()))
	reviews := make([]*v1.GitHubPRReview, 0, len(page.Reviews))
	for i := range page.Reviews {
		reviews = append(reviews, prReviewToProto(&page.Reviews[i]))
	}
	return reply.Of(ctx, &v1.ListGitHubPRReviewsResponse{
		Data: &v1.ListGitHubPRReviewsData{
			Reviews:  reviews,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubPRThreads lists inline review threads on a pull request.
func (s *PullRequestService) ListGitHubPRThreads(ctx context.Context, req *connect.Request[v1.ListGitHubPRThreadsRequest]) (*connect.Response[v1.ListGitHubPRThreadsResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRThreads(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetCursor(), int(msg.GetLimit()))
	threads := make([]*v1.GitHubPRThread, 0, len(page.Threads))
	for i := range page.Threads {
		threads = append(threads, prThreadToProto(&page.Threads[i]))
	}
	return reply.Of(ctx, &v1.ListGitHubPRThreadsResponse{
		Data: &v1.ListGitHubPRThreadsData{
			Threads:  threads,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubPRComments lists timeline comments on a pull request.
func (s *PullRequestService) ListGitHubPRComments(ctx context.Context, req *connect.Request[v1.ListGitHubPRCommentsRequest]) (*connect.Response[v1.ListGitHubPRCommentsResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRComments(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), pageInputFromProto(msg.GetPage()))
	return reply.Of(ctx, &v1.ListGitHubPRCommentsResponse{
		Data: &v1.ListGitHubPRCommentsData{
			Comments: commentsToProto(page.Comments),
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubPRViewedFiles lists the viewer's viewed states for files in a pull request.
func (s *PullRequestService) ListGitHubPRViewedFiles(ctx context.Context, req *connect.Request[v1.ListGitHubPRViewedFilesRequest]) (*connect.Response[v1.ListGitHubPRViewedFilesResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRViewedFiles(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetCursor(), int(msg.GetLimit()))
	return reply.Of(ctx, &v1.ListGitHubPRViewedFilesResponse{
		Data: &v1.ListGitHubPRViewedFilesData{
			Files:    viewedStatesToProto(page.Files),
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubPRTimeline lists structured timeline events for a pull request.
func (s *PullRequestService) ListGitHubPRTimeline(ctx context.Context, req *connect.Request[v1.ListGitHubPRTimelineRequest]) (*connect.Response[v1.ListGitHubPRTimelineResponse], error) {
	msg := req.Msg
	page, err := s.prs.ListPRTimeline(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetCursor(), int(msg.GetLimit()))
	items := make([]*v1.GitHubPRTimelineItem, 0, len(page.Items))
	for i := range page.Items {
		items = append(items, timelineItemToProto(&page.Items[i]))
	}
	return reply.Of(ctx, &v1.ListGitHubPRTimelineResponse{
		Data: &v1.ListGitHubPRTimelineData{
			Items:    items,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// CreateGitHubPullRequest opens a new pull request.
func (s *PullRequestService) CreateGitHubPullRequest(ctx context.Context, req *connect.Request[v1.CreateGitHubPullRequestRequest]) (*connect.Response[v1.CreateGitHubPullRequestResponse], error) {
	msg := req.Msg
	input := contract.CreatePRInput{
		Title:               msg.GetTitle(),
		Body:                msg.GetBody(),
		HeadBranch:          msg.GetHeadBranch(),
		BaseBranch:          msg.GetBaseBranch(),
		Draft:               msg.GetDraft(),
		MaintainerCanModify: msg.MaintainerCanModify,
		Labels:              msg.GetLabels(),
		Assignees:           msg.GetAssignees(),
		Reviewers:           msg.GetReviewers(),
	}
	pr, err := s.prs.CreatePullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), &input)
	return reply.Of(ctx, &v1.CreateGitHubPullRequestResponse{
		Data: &v1.CreateGitHubPullRequestData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// UpdateGitHubPullRequest updates mutable pull request fields.
func (s *PullRequestService) UpdateGitHubPullRequest(ctx context.Context, req *connect.Request[v1.UpdateGitHubPullRequestRequest]) (*connect.Response[v1.UpdateGitHubPullRequestResponse], error) {
	msg := req.Msg
	patch := contract.UpdatePRPatch{
		Title:      msg.Title,
		Body:       msg.Body,
		BaseBranch: msg.BaseBranch,
		Labels:     stringListPtr(msg.GetLabels()),
		Assignees:  stringListPtr(msg.GetAssignees()),
		Reviewers:  stringListPtr(msg.GetReviewers()),
	}
	pr, err := s.prs.UpdatePullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), patch)
	return reply.Of(ctx, &v1.UpdateGitHubPullRequestResponse{
		Data: &v1.UpdateGitHubPullRequestData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// SetGitHubPullRequestDraft toggles draft status on a pull request.
func (s *PullRequestService) SetGitHubPullRequestDraft(ctx context.Context, req *connect.Request[v1.SetGitHubPullRequestDraftRequest]) (*connect.Response[v1.SetGitHubPullRequestDraftResponse], error) {
	msg := req.Msg
	pr, err := s.prs.SetPullRequestDraft(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetDraft())
	return reply.Of(ctx, &v1.SetGitHubPullRequestDraftResponse{
		Data: &v1.SetGitHubPullRequestDraftData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// CloseGitHubPullRequest closes an open pull request.
func (s *PullRequestService) CloseGitHubPullRequest(ctx context.Context, req *connect.Request[v1.CloseGitHubPullRequestRequest]) (*connect.Response[v1.CloseGitHubPullRequestResponse], error) {
	msg := req.Msg
	pr, err := s.prs.ClosePullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()))
	return reply.Of(ctx, &v1.CloseGitHubPullRequestResponse{
		Data: &v1.CloseGitHubPullRequestData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// ReopenGitHubPullRequest reopens a closed pull request.
func (s *PullRequestService) ReopenGitHubPullRequest(ctx context.Context, req *connect.Request[v1.ReopenGitHubPullRequestRequest]) (*connect.Response[v1.ReopenGitHubPullRequestResponse], error) {
	msg := req.Msg
	pr, err := s.prs.ReopenPullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()))
	return reply.Of(ctx, &v1.ReopenGitHubPullRequestResponse{
		Data: &v1.ReopenGitHubPullRequestData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// MergeGitHubPullRequest merges a pull request.
func (s *PullRequestService) MergeGitHubPullRequest(ctx context.Context, req *connect.Request[v1.MergeGitHubPullRequestRequest]) (*connect.Response[v1.MergeGitHubPullRequestResponse], error) {
	msg := req.Msg
	res, err := s.prs.MergePullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), contract.MergePRInput{
		Method:          contract.MergeMethod(msg.GetMethod()),
		CommitTitle:     msg.GetCommitTitle(),
		CommitMessage:   msg.GetCommitMessage(),
		ExpectedHeadSHA: msg.GetExpectedHeadSha(),
		DeleteBranch:    msg.GetDeleteBranch(),
	})
	return reply.Of(ctx, &v1.MergeGitHubPullRequestResponse{
		Data: &v1.MergeGitHubPullRequestData{
			Merged:  res.Merged,
			Sha:     res.SHA,
			Message: res.Message,
		},
	}, err), nil
}

// SetGitHubPullRequestAutoMerge enables or disables auto-merge on a pull request.
func (s *PullRequestService) SetGitHubPullRequestAutoMerge(ctx context.Context, req *connect.Request[v1.SetGitHubPullRequestAutoMergeRequest]) (*connect.Response[v1.SetGitHubPullRequestAutoMergeResponse], error) {
	msg := req.Msg
	pr, err := s.prs.SetPullRequestAutoMerge(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), contract.AutoMergeInput{
		Enabled:       msg.GetEnabled(),
		Method:        contract.MergeMethod(msg.GetMethod()),
		CommitTitle:   msg.GetCommitTitle(),
		CommitMessage: msg.GetCommitMessage(),
	})
	return reply.Of(ctx, &v1.SetGitHubPullRequestAutoMergeResponse{
		Data: &v1.SetGitHubPullRequestAutoMergeData{PullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// UpdateGitHubPullRequestBranch updates a pull request branch with the latest base branch commits.
func (s *PullRequestService) UpdateGitHubPullRequestBranch(ctx context.Context, req *connect.Request[v1.UpdateGitHubPullRequestBranchRequest]) (*connect.Response[v1.UpdateGitHubPullRequestBranchResponse], error) {
	msg := req.Msg
	err := s.prs.UpdatePullRequestBranch(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetExpectedHeadSha())
	return reply.Of(ctx, &v1.UpdateGitHubPullRequestBranchResponse{
		Data: &v1.UpdateGitHubPullRequestBranchData{},
	}, err), nil
}

// SubmitGitHubPRReview submits a pull request review.
func (s *PullRequestService) SubmitGitHubPRReview(ctx context.Context, req *connect.Request[v1.SubmitGitHubPRReviewRequest]) (*connect.Response[v1.SubmitGitHubPRReviewResponse], error) {
	msg := req.Msg
	comments := make([]contract.ReviewDraftComment, 0, len(msg.GetComments()))
	for _, c := range msg.GetComments() {
		comments = append(comments, contract.ReviewDraftComment{
			Path:      c.GetPath(),
			Line:      int(c.GetLine()),
			Side:      c.GetSide(),
			Body:      c.GetBody(),
			StartLine: int(c.GetStartLine()),
			StartSide: c.GetStartSide(),
		})
	}
	review, err := s.prs.SubmitPRReview(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), contract.SubmitReviewInput{
		Event:     contract.ReviewEvent(msg.GetEvent()),
		Body:      msg.GetBody(),
		CommitSHA: msg.GetCommitSha(),
		Comments:  comments,
	})
	return reply.Of(ctx, &v1.SubmitGitHubPRReviewResponse{
		Data: &v1.SubmitGitHubPRReviewData{Review: prReviewToProto(&review)},
	}, err), nil
}

// CreateGitHubPRComment posts a timeline comment on a pull request.
func (s *PullRequestService) CreateGitHubPRComment(ctx context.Context, req *connect.Request[v1.CreateGitHubPRCommentRequest]) (*connect.Response[v1.CreateGitHubPRCommentResponse], error) {
	msg := req.Msg
	comment, err := s.prs.CreatePRComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetBody())
	return reply.Of(ctx, &v1.CreateGitHubPRCommentResponse{
		Data: &v1.CreateGitHubPRCommentData{Comment: commentToProto(&comment)},
	}, err), nil
}

// UpdateGitHubPRComment edits a pull request timeline comment.
func (s *PullRequestService) UpdateGitHubPRComment(ctx context.Context, req *connect.Request[v1.UpdateGitHubPRCommentRequest]) (*connect.Response[v1.UpdateGitHubPRCommentResponse], error) {
	msg := req.Msg
	comment, err := s.prs.UpdatePRComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetCommentId(), msg.GetBody())
	return reply.Of(ctx, &v1.UpdateGitHubPRCommentResponse{
		Data: &v1.UpdateGitHubPRCommentData{Comment: commentToProto(&comment)},
	}, err), nil
}

// DeleteGitHubPRComment deletes a pull request timeline comment.
func (s *PullRequestService) DeleteGitHubPRComment(ctx context.Context, req *connect.Request[v1.DeleteGitHubPRCommentRequest]) (*connect.Response[v1.DeleteGitHubPRCommentResponse], error) {
	msg := req.Msg
	err := s.prs.DeletePRComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetCommentId())
	return reply.Of(ctx, &v1.DeleteGitHubPRCommentResponse{
		Data: &v1.DeleteGitHubPRCommentData{},
	}, err), nil
}

// ReplyGitHubPRReviewThread replies to an inline review thread on a pull request.
func (s *PullRequestService) ReplyGitHubPRReviewThread(ctx context.Context, req *connect.Request[v1.ReplyGitHubPRReviewThreadRequest]) (*connect.Response[v1.ReplyGitHubPRReviewThreadResponse], error) {
	msg := req.Msg
	comment, err := s.prs.ReplyPRReviewThread(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetThreadNativeRef(), msg.GetBody())
	return reply.Of(ctx, &v1.ReplyGitHubPRReviewThreadResponse{
		Data: &v1.ReplyGitHubPRReviewThreadData{Comment: prThreadCommentToProto(&comment)},
	}, err), nil
}

// SetGitHubPRReviewThreadResolved resolves or unresolves an inline review thread.
func (s *PullRequestService) SetGitHubPRReviewThreadResolved(ctx context.Context, req *connect.Request[v1.SetGitHubPRReviewThreadResolvedRequest]) (*connect.Response[v1.SetGitHubPRReviewThreadResolvedResponse], error) {
	msg := req.Msg
	thread, err := s.prs.SetPRReviewThreadResolved(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetThreadNativeRef(), msg.GetResolved())
	return reply.Of(ctx, &v1.SetGitHubPRReviewThreadResolvedResponse{
		Data: &v1.SetGitHubPRReviewThreadResolvedData{Thread: prThreadToProto(&thread)},
	}, err), nil
}

// UpdateGitHubPRReviewComment edits an inline pull request review comment.
func (s *PullRequestService) UpdateGitHubPRReviewComment(ctx context.Context, req *connect.Request[v1.UpdateGitHubPRReviewCommentRequest]) (*connect.Response[v1.UpdateGitHubPRReviewCommentResponse], error) {
	msg := req.Msg
	comment, err := s.prs.UpdatePRReviewComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetCommentNativeRef(), msg.GetBody())
	return reply.Of(ctx, &v1.UpdateGitHubPRReviewCommentResponse{
		Data: &v1.UpdateGitHubPRReviewCommentData{Comment: prThreadCommentToProto(&comment)},
	}, err), nil
}

// DeleteGitHubPRReviewComment deletes an inline pull request review comment.
func (s *PullRequestService) DeleteGitHubPRReviewComment(ctx context.Context, req *connect.Request[v1.DeleteGitHubPRReviewCommentRequest]) (*connect.Response[v1.DeleteGitHubPRReviewCommentResponse], error) {
	msg := req.Msg
	err := s.prs.DeletePRReviewComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetCommentNativeRef())
	return reply.Of(ctx, &v1.DeleteGitHubPRReviewCommentResponse{
		Data: &v1.DeleteGitHubPRReviewCommentData{},
	}, err), nil
}

// SetGitHubPRFilesViewed marks or unmarks files as viewed on a pull request.
func (s *PullRequestService) SetGitHubPRFilesViewed(ctx context.Context, req *connect.Request[v1.SetGitHubPRFilesViewedRequest]) (*connect.Response[v1.SetGitHubPRFilesViewedResponse], error) {
	msg := req.Msg
	updates := make([]contract.PRFileViewedUpdate, 0, len(msg.GetUpdates()))
	for _, u := range msg.GetUpdates() {
		updates = append(updates, contract.PRFileViewedUpdate{
			Path:   u.GetPath(),
			Viewed: u.GetViewed(),
		})
	}
	files, err := s.prs.SetPRFilesViewed(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), updates)
	return reply.Of(ctx, &v1.SetGitHubPRFilesViewedResponse{
		Data: &v1.SetGitHubPRFilesViewedData{Files: viewedStatesToProto(files)},
	}, err), nil
}

// AddGitHubReaction adds a reaction to a pull request, review, or comment.
func (s *PullRequestService) AddGitHubReaction(ctx context.Context, req *connect.Request[v1.AddGitHubReactionRequest]) (*connect.Response[v1.AddGitHubReactionResponse], error) {
	msg := req.Msg
	group, err := s.prs.AddReaction(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetSubjectNativeRef(), contract.ReactionContent(msg.GetContent()))
	return reply.Of(ctx, &v1.AddGitHubReactionResponse{
		Data: &v1.AddGitHubReactionData{Group: reactionGroupToProto(group)},
	}, err), nil
}

// RemoveGitHubReaction removes a reaction from a pull request, review, or comment.
func (s *PullRequestService) RemoveGitHubReaction(ctx context.Context, req *connect.Request[v1.RemoveGitHubReactionRequest]) (*connect.Response[v1.RemoveGitHubReactionResponse], error) {
	msg := req.Msg
	group, err := s.prs.RemoveReaction(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetSubjectNativeRef(), contract.ReactionContent(msg.GetContent()))
	return reply.Of(ctx, &v1.RemoveGitHubReactionResponse{
		Data: &v1.RemoveGitHubReactionData{Group: reactionGroupToProto(group)},
	}, err), nil
}

// DeleteGitHubPRBranch safely deletes a closed or merged pull request head branch.
func (s *PullRequestService) DeleteGitHubPRBranch(ctx context.Context, req *connect.Request[v1.DeleteGitHubPRBranchRequest]) (*connect.Response[v1.DeleteGitHubPRBranchResponse], error) {
	msg := req.Msg
	res, err := s.prs.DeletePRBranch(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetExpectedHeadSha())
	return reply.Of(ctx, &v1.DeleteGitHubPRBranchResponse{
		Data: &v1.DeleteGitHubPRBranchData{
			Deleted: res.Deleted,
			Branch:  res.Branch,
		},
	}, err), nil
}

// RevertGitHubPullRequest creates a revert pull request for a merged pull request.
func (s *PullRequestService) RevertGitHubPullRequest(ctx context.Context, req *connect.Request[v1.RevertGitHubPullRequestRequest]) (*connect.Response[v1.RevertGitHubPullRequestResponse], error) {
	msg := req.Msg
	pr, err := s.prs.RevertPullRequest(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()))
	return reply.Of(ctx, &v1.RevertGitHubPullRequestResponse{
		Data: &v1.RevertGitHubPullRequestData{RevertPullRequest: pullRequestToProto(&pr)},
	}, err), nil
}

// RerunGitHubPRChecks reruns failed or all jobs for a workflow run or check suite.
func (s *PullRequestService) RerunGitHubPRChecks(ctx context.Context, req *connect.Request[v1.RerunGitHubPRChecksRequest]) (*connect.Response[v1.RerunGitHubPRChecksResponse], error) {
	msg := req.Msg
	err := s.prs.RerunPRChecks(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), contract.RerunChecksInput{
		WorkflowRunID: msg.GetWorkflowRunId(),
		CheckSuiteID:  msg.GetCheckSuiteId(),
		FailedOnly:    msg.GetFailedOnly(),
	})
	return reply.Of(ctx, &v1.RerunGitHubPRChecksResponse{
		Data: &v1.RerunGitHubPRChecksData{},
	}, err), nil
}
