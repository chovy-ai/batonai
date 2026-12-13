package githubimpl

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

// ListPullRequests lists pull requests in a repository with optional branch and status filters.
// Uses GraphQL for rich listing rows (review status, checks rollup, mergeability, optional stats)
// and falls back to REST only for legacy page-number > 1 or non-GraphQL sort keys.
func (s *Service) ListPullRequests(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, filter *github.ListPRFilter) (github.PullRequestPage, error) {
	if filter == nil {
		filter = &github.ListPRFilter{}
	}
	if canUseGraphQLPRList(filter) {
		return s.listPullRequestsGraphQL(ctx, ref, acct, filter)
	}
	return s.listPullRequestsREST(ctx, ref, acct, filter)
}

func (s *Service) listPullRequestsREST(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, filter *github.ListPRFilter) (github.PullRequestPage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, filter.Page)
	if st := strings.TrimSpace(filter.Status); st != "" {
		q.Set("state", st)
	}
	if head := strings.TrimSpace(filter.HeadBranch); head != "" {
		if !strings.Contains(head, ":") {
			head = ref.Owner + ":" + head
		}
		q.Set("head", head)
	}
	if base := strings.TrimSpace(filter.BaseBranch); base != "" {
		q.Set("base", base)
	}
	if sort := strings.TrimSpace(filter.Sort); sort != "" {
		q.Set("sort", sort)
	}
	if dir := strings.TrimSpace(filter.Direction); dir != "" {
		q.Set("direction", dir)
	}
	var raw []restPullRequest
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, "/pulls"), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.PullRequestPage{}, err
	}
	host := normalizeHost(ref.Host)
	prs := make([]github.PullRequest, 0, len(raw))
	for i := range raw {
		prs = append(prs, mapRESTPullRequest(host, ref.Owner, ref.Repo, &raw[i]))
	}
	return github.PullRequestPage{
		PullRequests: prs,
		PageInfo:     parsePageInfoFromLink(header, curPage),
	}, nil
}

// ListPRCommits lists commits on a pull request.
func (s *Service) ListPRCommits(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, page github.PageInput) (github.PRCommitPage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, page)
	var raw []restPRCommit
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/pulls/%d/commits", number)), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.PRCommitPage{}, err
	}
	commits := make([]github.PRCommit, 0, len(raw))
	for i := range raw {
		c := &raw[i]
		authorLogin := ""
		if c.Author != nil {
			authorLogin = c.Author.Login
		}
		committedAt := c.Commit.Committer.Date
		if committedAt.IsZero() {
			committedAt = c.Commit.Author.Date
		}
		commits = append(commits, github.PRCommit{
			SHA:         c.SHA,
			Message:     c.Commit.Message,
			AuthorName:  c.Commit.Author.Name,
			AuthorLogin: authorLogin,
			HTMLURL:     c.HTMLURL,
			CommittedAt: committedAt,
		})
	}
	return github.PRCommitPage{
		Commits:  commits,
		PageInfo: parsePageInfoFromLink(header, curPage),
	}, nil
}

// ListPRFiles lists files modified by a pull request.
func (s *Service) ListPRFiles(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, page github.PageInput) (github.PRFilePage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, page)
	var raw []restPRFile
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/pulls/%d/files", number)), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.PRFilePage{}, err
	}
	files := make([]github.PRFile, 0, len(raw))
	for _, f := range raw {
		files = append(files, github.PRFile{
			Filename:         f.Filename,
			PreviousFilename: f.PreviousFilename,
			Status:           strings.ToLower(f.Status),
			Additions:        f.Additions,
			Deletions:        f.Deletions,
			Changes:          f.Changes,
			Patch:            f.Patch,
		})
	}
	return github.PRFilePage{
		Files:    files,
		PageInfo: parsePageInfoFromLink(header, curPage),
	}, nil
}

// GetPRDiff downloads the raw unified diff of a pull request up to maxBytes.
func (s *Service) GetPRDiff(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, maxBytes int) (github.PRDiff, error) {
	if maxBytes <= 0 {
		maxBytes = defaultMaxDiffBytes
	}
	data, truncated, err := s.doRawDownload(ctx, s.httpClient, ref.Host, acct, repoPath(ref, fmt.Sprintf("/pulls/%d", number)), acceptDiff, maxBytes, false)
	if err != nil {
		return github.PRDiff{}, err
	}
	return github.PRDiff{Diff: string(data), Truncated: truncated}, nil
}

// ListPRChecks aggregates both Check Runs and legacy Commit Statuses for a pull request head commit.
// When a pull request number is provided, it uses GraphQL to populate workflow_run_id and is_required.
func (s *Service) ListPRChecks(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, headSHA string) (github.PRChecksSummary, error) {
	if number > 0 {
		return s.listPRChecksGraphQL(ctx, ref, acct, number)
	}
	return s.listPRChecksREST(ctx, ref, acct, number, headSHA)
}

func (s *Service) listPRChecksREST(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, headSHA string) (github.PRChecksSummary, error) {
	sha := strings.TrimSpace(headSHA)
	if sha == "" {
		var pr restPullRequest
		if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/pulls/%d", number)), nil, nil, acceptJSON, &pr); err != nil {
			return github.PRChecksSummary{}, err
		}
		sha = pr.Head.SHA
	}
	q := url.Values{}
	q.Set("per_page", strconv.Itoa(maxPerPage))

	var checkRunsResp struct {
		CheckRuns []restCheckRun `json:"check_runs"`
	}
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, "/commits/"+url.PathEscape(sha)+"/check-runs"), q, nil, acceptJSON, &checkRunsResp); err != nil {
		return github.PRChecksSummary{}, err
	}

	var statusResp struct {
		Statuses []restCommitStatus `json:"statuses"`
	}
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, "/commits/"+url.PathEscape(sha)+"/status"), nil, nil, acceptJSON, &statusResp); err != nil {
		return github.PRChecksSummary{}, err
	}

	checks := make([]github.CheckRun, 0, len(checkRunsResp.CheckRuns)+len(statusResp.Statuses))
	for i := range checkRunsResp.CheckRuns {
		cr := &checkRunsResp.CheckRuns[i]
		suiteID := int64(0)
		if cr.CheckSuite != nil {
			suiteID = cr.CheckSuite.ID
		}
		workflowName := ""
		if cr.App != nil {
			workflowName = cr.App.Name
		}
		detailsURL := cr.DetailsURL
		if detailsURL == "" {
			detailsURL = cr.HTMLURL
		}
		checks = append(checks, github.CheckRun{
			Kind:         github.CheckKindCheckRun,
			NativeRef:    cr.NodeID,
			JobID:        cr.ID,
			CheckSuiteID: suiteID,
			Name:         cr.Name,
			WorkflowName: workflowName,
			Status:       strings.ToLower(cr.Status),
			Conclusion:   strings.ToLower(cr.Conclusion),
			DetailsURL:   detailsURL,
			StartedAt:    cr.StartedAt,
			CompletedAt:  cr.CompletedAt,
		})
	}
	for i := range statusResp.Statuses {
		st := &statusResp.Statuses[i]
		status, conclusion := mapCommitStatus(st.State)
		checks = append(checks, github.CheckRun{
			Kind:        github.CheckKindStatusContext,
			NativeRef:   st.NodeID,
			Name:        st.Context,
			Status:      status,
			Conclusion:  conclusion,
			DetailsURL:  st.TargetURL,
			StartedAt:   st.CreatedAt,
			CompletedAt: st.UpdatedAt,
		})
	}

	return github.PRChecksSummary{
		HeadSHA:      sha,
		ChecksStatus: aggregateChecksStatus(checks),
		Checks:       checks,
	}, nil
}

// GetCheckJobLog downloads the tail-bounded log output for one GitHub Actions job.
func (s *Service) GetCheckJobLog(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, jobID int64, maxBytes int) (github.CheckJobLog, error) {
	if maxBytes <= 0 {
		maxBytes = defaultMaxLogBytes
	}
	data, truncated, err := s.doRawDownload(
		ctx,
		s.logHTTPClient,
		ref.Host,
		acct,
		repoPath(ref, fmt.Sprintf("/actions/jobs/%d/logs", jobID)),
		acceptJSON,
		maxBytes,
		true,
	)
	if err != nil {
		return github.CheckJobLog{}, err
	}
	return github.CheckJobLog{
		JobID:     jobID,
		Content:   string(data),
		Truncated: truncated,
	}, nil
}

// ListPRReviews lists submitted reviews on a pull request.
func (s *Service) ListPRReviews(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, page github.PageInput) (github.PRReviewPage, error) {
	q := url.Values{}
	curPage := applyPageQuery(q, page)
	var raw []restPRReview
	header, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/pulls/%d/reviews", number)), q, nil, acceptJSON, &raw)
	if err != nil {
		return github.PRReviewPage{}, err
	}
	reviews := make([]github.PRReview, 0, len(raw))
	for i := range raw {
		reviews = append(reviews, mapRESTReview(&raw[i]))
	}
	return github.PRReviewPage{
		Reviews:  reviews,
		PageInfo: parsePageInfoFromLink(header, curPage),
	}, nil
}

// ListPRComments lists timeline conversation comments on a pull request.
func (s *Service) ListPRComments(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, page github.PageInput) (github.CommentPage, error) {
	return s.ListIssueComments(ctx, ref, acct, number, page)
}

// CreatePullRequest opens a new pull request and optionally applies labels, assignees, and reviewers.
func (s *Service) CreatePullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, input *github.CreatePRInput) (github.PullRequest, error) {
	if input == nil {
		input = &github.CreatePRInput{}
	}
	body := map[string]any{
		"title": input.Title,
		"body":  input.Body,
		"head":  input.HeadBranch,
		"base":  input.BaseBranch,
		"draft": input.Draft,
	}
	if input.MaintainerCanModify != nil {
		body["maintainer_can_modify"] = *input.MaintainerCanModify
	}
	var raw restPullRequest
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, "/pulls"), nil, body, acceptJSON, &raw); err != nil {
		return github.PullRequest{}, err
	}
	extraMutated := false
	if len(input.Labels) > 0 {
		if _, err := s.SetIssueLabels(ctx, ref, acct, raw.Number, input.Labels); err != nil {
			return github.PullRequest{}, err
		}
		extraMutated = true
	}
	if len(input.Assignees) > 0 {
		if _, err := s.SetIssueAssignees(ctx, ref, acct, raw.Number, input.Assignees); err != nil {
			return github.PullRequest{}, err
		}
		extraMutated = true
	}
	if len(input.Reviewers) > 0 {
		if err := s.requestPRReviewers(ctx, ref, acct, raw.Number, input.Reviewers); err != nil {
			return github.PullRequest{}, err
		}
		extraMutated = true
	}
	if extraMutated {
		if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/pulls/%d", raw.Number)), nil, nil, acceptJSON, &raw); err != nil {
			return github.PullRequest{}, err
		}
	}
	return mapRESTPullRequest(normalizeHost(ref.Host), ref.Owner, ref.Repo, &raw), nil
}

// UpdatePullRequest patches mutable fields on an existing pull request.
func (s *Service) UpdatePullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, patch github.UpdatePRPatch) (github.PullRequest, error) {
	body := make(map[string]any)
	if patch.Title != nil {
		body["title"] = *patch.Title
	}
	if patch.Body != nil {
		body["body"] = *patch.Body
	}
	if patch.BaseBranch != nil {
		body["base"] = *patch.BaseBranch
	}
	if len(body) > 0 {
		if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPatch, repoPath(ref, fmt.Sprintf("/pulls/%d", number)), nil, body, acceptJSON, nil); err != nil {
			return github.PullRequest{}, err
		}
	}
	if patch.Labels != nil {
		if _, err := s.SetIssueLabels(ctx, ref, acct, number, *patch.Labels); err != nil {
			return github.PullRequest{}, err
		}
	}
	if patch.Assignees != nil {
		if _, err := s.SetIssueAssignees(ctx, ref, acct, number, *patch.Assignees); err != nil {
			return github.PullRequest{}, err
		}
	}
	if patch.Reviewers != nil {
		if err := s.requestPRReviewers(ctx, ref, acct, number, *patch.Reviewers); err != nil {
			return github.PullRequest{}, err
		}
	}
	return s.GetPullRequest(ctx, ref, acct, number)
}

// ClosePullRequest closes an open pull request without merging.
func (s *Service) ClosePullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (github.PullRequest, error) {
	return s.setPRState(ctx, ref, acct, number, "closed")
}

// ReopenPullRequest reopens a previously closed pull request.
func (s *Service) ReopenPullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (github.PullRequest, error) {
	return s.setPRState(ctx, ref, acct, number, "open")
}

func (s *Service) setPRState(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, state string) (github.PullRequest, error) {
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPatch, repoPath(ref, fmt.Sprintf("/pulls/%d", number)), nil, map[string]any{"state": state}, acceptJSON, nil); err != nil {
		return github.PullRequest{}, err
	}
	return s.GetPullRequest(ctx, ref, acct, number)
}

// MergePullRequest merges a pull request and optionally deletes its head branch in the repository.
func (s *Service) MergePullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, input github.MergePRInput) (github.MergePRResult, error) {
	var headBranch string
	if input.DeleteBranch {
		var pr restPullRequest
		if _, err := s.doREST(ctx, ref.Host, acct, http.MethodGet, repoPath(ref, fmt.Sprintf("/pulls/%d", number)), nil, nil, acceptJSON, &pr); err != nil {
			return github.MergePRResult{}, err
		}
		headBranch = pr.Head.Ref
	}
	body := make(map[string]any)
	if input.Method != "" {
		body["merge_method"] = string(input.Method)
	}
	if input.CommitTitle != "" {
		body["commit_title"] = input.CommitTitle
	}
	if input.CommitMessage != "" {
		body["commit_message"] = input.CommitMessage
	}
	if input.ExpectedHeadSHA != "" {
		body["sha"] = input.ExpectedHeadSHA
	}
	var res struct {
		Merged  bool   `json:"merged"`
		SHA     string `json:"sha"`
		Message string `json:"message"`
	}
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPut, repoPath(ref, fmt.Sprintf("/pulls/%d/merge", number)), nil, body, acceptJSON, &res); err != nil {
		return github.MergePRResult{}, err
	}
	if res.Merged && input.DeleteBranch && headBranch != "" {
		deletePath := repoPath(ref, "/git/refs/heads/"+escapeBranchPath(headBranch))
		if _, delErr := s.doREST(ctx, ref.Host, acct, http.MethodDelete, deletePath, nil, nil, acceptJSON, nil); delErr != nil {
			var apiErr *github.APIError
			if !errors.As(delErr, &apiErr) || (apiErr.StatusCode != http.StatusNotFound && apiErr.StatusCode != http.StatusUnprocessableEntity) {
				s.logger.Warn("failed to delete head branch after pr merge", "owner", ref.Owner, "repo", ref.Repo, "branch", headBranch, "err", delErr)
			}
		}
	}
	return github.MergePRResult{Merged: res.Merged, SHA: res.SHA, Message: res.Message}, nil
}

// UpdatePullRequestBranch asks GitHub to merge the base branch into the PR head branch.
func (s *Service) UpdatePullRequestBranch(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, expectedHeadSHA string) error {
	var body any
	if sha := strings.TrimSpace(expectedHeadSHA); sha != "" {
		body = map[string]any{"expected_head_sha": sha}
	}
	_, err := s.doREST(ctx, ref.Host, acct, http.MethodPut, repoPath(ref, fmt.Sprintf("/pulls/%d/update-branch", number)), nil, body, acceptJSON, nil)
	return err
}

// SubmitPRReview submits an approve, request-changes, or comment review on a pull request.
func (s *Service) SubmitPRReview(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, input github.SubmitReviewInput) (github.PRReview, error) {
	body := map[string]any{
		"event": strings.ToUpper(string(input.Event)),
	}
	if input.Body != "" {
		body["body"] = input.Body
	}
	if input.CommitSHA != "" {
		body["commit_id"] = input.CommitSHA
	}
	if len(input.Comments) > 0 {
		body["comments"] = buildReviewDraftComments(input.Comments)
	}
	var raw restPRReview
	if _, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, fmt.Sprintf("/pulls/%d/reviews", number)), nil, body, acceptJSON, &raw); err != nil {
		return github.PRReview{}, err
	}
	return mapRESTReview(&raw), nil
}

func buildReviewDraftComments(drafts []github.ReviewDraftComment) []map[string]any {
	comments := make([]map[string]any, 0, len(drafts))
	for _, c := range drafts {
		item := map[string]any{
			"path": c.Path,
			"line": c.Line,
			"body": c.Body,
		}
		if c.Side != "" {
			item["side"] = strings.ToUpper(c.Side)
		}
		if c.StartLine > 0 {
			item["start_line"] = c.StartLine
			startSide := c.StartSide
			if startSide == "" {
				startSide = c.Side
			}
			if startSide != "" {
				item["start_side"] = strings.ToUpper(startSide)
			}
		}
		comments = append(comments, item)
	}
	return comments
}

// CreatePRComment creates a timeline conversation comment on a pull request.
func (s *Service) CreatePRComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, body string) (github.Comment, error) {
	return s.CreateIssueComment(ctx, ref, acct, number, body)
}

// UpdatePRComment edits a pull request timeline conversation comment.
func (s *Service) UpdatePRComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, commentID int64, body string) (github.Comment, error) {
	return s.UpdateIssueComment(ctx, ref, acct, commentID, body)
}

// DeletePRComment deletes a pull request timeline conversation comment.
func (s *Service) DeletePRComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, commentID int64) error {
	return s.DeleteIssueComment(ctx, ref, acct, commentID)
}

// RerunPRChecks triggers a rerun of a GitHub Actions workflow run or check suite.
func (s *Service) RerunPRChecks(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, input github.RerunChecksInput) error {
	if input.WorkflowRunID > 0 {
		suffix := fmt.Sprintf("/actions/runs/%d/rerun", input.WorkflowRunID)
		if input.FailedOnly {
			suffix = fmt.Sprintf("/actions/runs/%d/rerun-failed-jobs", input.WorkflowRunID)
		}
		_, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, suffix), nil, nil, acceptJSON, nil)
		return err
	}
	if input.CheckSuiteID > 0 {
		suffix := fmt.Sprintf("/check-suites/%d/rerequest", input.CheckSuiteID)
		_, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, suffix), nil, nil, acceptJSON, nil)
		return err
	}
	return &github.APIError{StatusCode: http.StatusUnprocessableEntity, Kind: "validation", Message: "workflow_run_id or check_suite_id is required"}
}

func (s *Service) requestPRReviewers(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, reviewers []string) error {
	if len(reviewers) == 0 {
		return nil
	}
	body := map[string]any{"reviewers": reviewers}
	_, err := s.doREST(ctx, ref.Host, acct, http.MethodPost, repoPath(ref, fmt.Sprintf("/pulls/%d/requested_reviewers", number)), nil, body, acceptJSON, nil)
	return err
}

func escapeBranchPath(branch string) string {
	parts := strings.Split(branch, "/")
	for i, part := range parts {
		parts[i] = url.PathEscape(part)
	}
	return strings.Join(parts, "/")
}

type restPullRequest struct {
	Number             int         `json:"number"`
	NodeID             string      `json:"node_id"`
	HTMLURL            string      `json:"html_url"`
	Title              string      `json:"title"`
	Body               string      `json:"body"`
	State              string      `json:"state"`
	Draft              bool        `json:"draft"`
	Merged             bool        `json:"merged"`
	Mergeable          *bool       `json:"mergeable"`
	MergeableState     string      `json:"mergeable_state"`
	Additions          int         `json:"additions"`
	Deletions          int         `json:"deletions"`
	ChangedFiles       int         `json:"changed_files"`
	Comments           int         `json:"comments"`
	CreatedAt          time.Time   `json:"created_at"`
	UpdatedAt          time.Time   `json:"updated_at"`
	MergedAt           *time.Time  `json:"merged_at"`
	ClosedAt           *time.Time  `json:"closed_at"`
	User               *restUser   `json:"user"`
	Labels             []restLabel `json:"labels"`
	Assignees          []restUser  `json:"assignees"`
	RequestedReviewers []restUser  `json:"requested_reviewers"`
	AutoMerge          *struct {
		MergeMethod string `json:"merge_method"`
	} `json:"auto_merge"`
	Base struct {
		Ref string `json:"ref"`
	} `json:"base"`
	Head struct {
		Ref string `json:"ref"`
		SHA string `json:"sha"`
	} `json:"head"`
}

type restPRCommit struct {
	SHA     string    `json:"sha"`
	HTMLURL string    `json:"html_url"`
	Author  *restUser `json:"author"`
	Commit  struct {
		Message string `json:"message"`
		Author  struct {
			Name string    `json:"name"`
			Date time.Time `json:"date"`
		} `json:"author"`
		Committer struct {
			Date time.Time `json:"date"`
		} `json:"committer"`
	} `json:"commit"`
}

type restPRFile struct {
	Filename         string `json:"filename"`
	PreviousFilename string `json:"previous_filename"`
	Status           string `json:"status"`
	Additions        int    `json:"additions"`
	Deletions        int    `json:"deletions"`
	Changes          int    `json:"changes"`
	Patch            string `json:"patch"`
}

type restCheckRun struct {
	ID          int64      `json:"id"`
	NodeID      string     `json:"node_id"`
	Name        string     `json:"name"`
	Status      string     `json:"status"`
	Conclusion  string     `json:"conclusion"`
	DetailsURL  string     `json:"details_url"`
	HTMLURL     string     `json:"html_url"`
	StartedAt   *time.Time `json:"started_at"`
	CompletedAt *time.Time `json:"completed_at"`
	CheckSuite  *struct {
		ID int64 `json:"id"`
	} `json:"check_suite"`
	App *struct {
		Name string `json:"name"`
	} `json:"app"`
}

type restCommitStatus struct {
	NodeID    string     `json:"node_id"`
	Context   string     `json:"context"`
	State     string     `json:"state"`
	TargetURL string     `json:"target_url"`
	CreatedAt *time.Time `json:"created_at"`
	UpdatedAt *time.Time `json:"updated_at"`
}

type restPRReview struct {
	ID          int64      `json:"id"`
	NodeID      string     `json:"node_id"`
	User        *restUser  `json:"user"`
	State       string     `json:"state"`
	Body        string     `json:"body"`
	CommitID    string     `json:"commit_id"`
	HTMLURL     string     `json:"html_url"`
	SubmittedAt *time.Time `json:"submitted_at"`
}

func mapRESTPullRequest(host, owner, repo string, src *restPullRequest) github.PullRequest {
	mergeableStr := ""
	if src.Mergeable != nil {
		if *src.Mergeable {
			mergeableStr = "MERGEABLE"
		} else {
			mergeableStr = "CONFLICTING"
		}
	}
	pr := github.PullRequest{
		Host:             host,
		Owner:            owner,
		Repo:             repo,
		Number:           src.Number,
		NativeRef:        src.NodeID,
		HTMLURL:          src.HTMLURL,
		Title:            src.Title,
		Body:             src.Body,
		Author:           mapRESTUser(src.User),
		Status:           normalizePRStatus(src.State, src.Merged || src.MergedAt != nil),
		IsDraft:          src.Draft,
		BaseBranch:       src.Base.Ref,
		HeadBranch:       src.Head.Ref,
		HeadSHA:          src.Head.SHA,
		Additions:        src.Additions,
		Deletions:        src.Deletions,
		ChangedFiles:     src.ChangedFiles,
		Mergeability:     normalizeMergeability(mergeableStr, src.MergeableState),
		MergeStateStatus: strings.ToLower(src.MergeableState),
		ChecksStatus:     github.ChecksStatusNone,
		ReviewStatus:     github.ReviewStatusNone,
		CommentCount:     src.Comments,
		MergedAt:         src.MergedAt,
		ClosedAt:         src.ClosedAt,
		CreatedAt:        src.CreatedAt,
		UpdatedAt:        src.UpdatedAt,
	}
	if src.AutoMerge != nil {
		pr.AutoMergeMethod = github.MergeMethod(strings.ToLower(src.AutoMerge.MergeMethod))
	}
	for _, lbl := range src.Labels {
		pr.Labels = append(pr.Labels, mapRESTLabel(lbl))
	}
	for i := range src.Assignees {
		pr.Assignees = append(pr.Assignees, mapRESTUser(&src.Assignees[i]))
	}
	for i := range src.RequestedReviewers {
		pr.RequestedReviewers = append(pr.RequestedReviewers, mapRESTUser(&src.RequestedReviewers[i]))
	}
	return pr
}

func mapRESTReview(src *restPRReview) github.PRReview {
	return github.PRReview{
		NativeRef:   src.NodeID,
		ID:          src.ID,
		Author:      mapRESTUser(src.User),
		Decision:    github.ReviewDecision(strings.ToLower(src.State)),
		Body:        src.Body,
		CommitSHA:   src.CommitID,
		HTMLURL:     src.HTMLURL,
		SubmittedAt: src.SubmittedAt,
	}
}

func mapCommitStatus(state string) (status, conclusion string) {
	switch strings.ToLower(state) {
	case "pending":
		return "pending", ""
	case "success":
		return "completed", "success"
	case "failure", "error":
		return "completed", "failure"
	default:
		return strings.ToLower(state), ""
	}
}

func aggregateChecksStatus(checks []github.CheckRun) github.ChecksStatus {
	if len(checks) == 0 {
		return github.ChecksStatusNone
	}
	var hasRunning, hasPending, hasCancelled, hasPassed bool
	for i := range checks {
		c := &checks[i]
		switch c.Status {
		case "in_progress":
			hasRunning = true
		case "queued", "waiting", "pending", "requested":
			hasPending = true
		case "completed":
			switch c.Conclusion {
			case "failure", "timed_out", "action_required", "startup_failure":
				return github.ChecksStatusFailed
			case "cancelled":
				hasCancelled = true
			case "success", "neutral", "skipped":
				hasPassed = true
			}
		}
	}
	if hasRunning {
		return github.ChecksStatusRunning
	}
	if hasPending {
		return github.ChecksStatusPending
	}
	if hasCancelled {
		return github.ChecksStatusCancelled
	}
	if hasPassed {
		return github.ChecksStatusPassed
	}
	return github.ChecksStatusNone
}
