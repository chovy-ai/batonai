package githubimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

type graphqlRequest struct {
	Query     string         `json:"query"`
	Variables map[string]any `json:"variables,omitempty"`
}

type graphqlError struct {
	Type    string `json:"type"`
	Message string `json:"message"`
}

type graphqlEnvelope struct {
	Data   json.RawMessage `json:"data"`
	Errors []graphqlError  `json:"errors"`
}

func (s *Service) doGraphQL(
	ctx context.Context,
	host string,
	acct github.AccountSelector,
	query string,
	vars map[string]any,
	out any,
) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	payload, err := json.Marshal(graphqlRequest{Query: query, Variables: vars})
	if err != nil {
		return fmt.Errorf("marshal github graphql request: %w", err)
	}
	resp, err := s.executeWithTokenRetry(ctx, host, acct, func(token string) (restResponse, error) {
		return s.sendREST(ctx, s.httpClient, s.graphqlEndpoint(host), nil, http.MethodPost, token, acceptJSON, payload)
	})
	if err != nil {
		return err
	}
	var env graphqlEnvelope
	if err := json.Unmarshal(resp.body, &env); err != nil {
		return fmt.Errorf("decode github graphql envelope: %w: %w", github.ErrUpstreamError, err)
	}
	if len(env.Errors) > 0 {
		return mapGraphQLErrors(env.Errors)
	}
	if out != nil && len(env.Data) > 0 {
		if err := json.Unmarshal(env.Data, out); err != nil {
			return fmt.Errorf("decode github graphql data: %w: %w", github.ErrUpstreamError, err)
		}
	}
	return nil
}

func mapGraphQLErrors(errs []graphqlError) error {
	first := errs[0]
	switch strings.ToUpper(first.Type) {
	case "NOT_FOUND":
		return &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: first.Message}
	case "FORBIDDEN":
		return &github.APIError{StatusCode: http.StatusForbidden, Kind: "permission_denied", Message: first.Message}
	case "RATE_LIMITED":
		return fmt.Errorf("%s: %w", first.Message, github.ErrRateLimited)
	case "INSUFFICIENT_SCOPES":
		return fmt.Errorf("%s: %w", first.Message, github.ErrGHInsufficientScope)
	default:
		lower := strings.ToLower(first.Message)
		if strings.Contains(lower, "could not resolve to a pullrequest") || strings.Contains(lower, "could not resolve to a node") {
			return &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: first.Message}
		}
		if strings.Contains(lower, "protected branch") || strings.Contains(lower, "auto-merge") || strings.Contains(lower, "conflict") {
			return &github.APIError{StatusCode: http.StatusConflict, Kind: "conflict", Message: first.Message}
		}
		return fmt.Errorf("github graphql (%s): %s: %w", first.Type, first.Message, github.ErrUpstreamError)
	}
}

// GetPullRequest fetches an aggregated pull request view including mergeability, CI rollup, and review summary.
func (s *Service) GetPullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (github.PullRequest, error) {
	const query = `
query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      id
      number
      url
      title
      body
      state
      isDraft
      baseRefName
      headRefName
      headRefOid
      additions
      deletions
      changedFiles
      mergeable
      mergeStateStatus
      reviewDecision
      createdAt
      updatedAt
      mergedAt
      closedAt
      author { login avatarUrl url __typename }
      autoMergeRequest { mergeMethod }
      comments { totalCount }
      labels(first: 50) { nodes { name color description } }
      assignees(first: 20) { nodes { login avatarUrl url } }
      reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login avatarUrl url } } } }
      reviewThreads(first: 100) { nodes { isResolved } }
      commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
    }
  }
}`
	var data struct {
		Repository *struct {
			PullRequest *gqlPullRequest `json:"pullRequest"`
		} `json:"repository"`
	}
	vars := map[string]any{"owner": ref.Owner, "repo": ref.Repo, "number": number}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.PullRequest{}, err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil {
		return github.PullRequest{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	return mapGQLPullRequest(normalizeHost(ref.Host), ref.Owner, ref.Repo, data.Repository.PullRequest), nil
}

// ListPRThreads fetches cursor-paginated inline review threads for a pull request.
func (s *Service) ListPRThreads(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, cursor string, limit int) (github.PRThreadPage, error) {
	if limit <= 0 {
		limit = defaultPerPage
	}
	if limit > maxPerPage {
		limit = maxPerPage
	}
	const query = `
query($owner: String!, $repo: String!, $number: Int!, $limit: Int!, $cursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviewThreads(first: $limit, after: $cursor) {
        totalCount
        pageInfo { endCursor hasNextPage }
        nodes {
          id
          path
          line
          diffSide
          isResolved
          isOutdated
          comments(first: 50) {
            nodes {
              id
              databaseId
              body
              url
              createdAt
              updatedAt
              author { login avatarUrl url __typename }
            }
          }
        }
      }
    }
  }
}`
	vars := map[string]any{"owner": ref.Owner, "repo": ref.Repo, "number": number, "limit": limit}
	if cursor != "" {
		vars["cursor"] = cursor
	}
	var data struct {
		Repository *struct {
			PullRequest *struct {
				ReviewThreads struct {
					TotalCount int `json:"totalCount"`
					PageInfo   struct {
						EndCursor   string `json:"endCursor"`
						HasNextPage bool   `json:"hasNextPage"`
					} `json:"pageInfo"`
					Nodes []gqlReviewThread `json:"nodes"`
				} `json:"reviewThreads"`
			} `json:"pullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.PRThreadPage{}, err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil {
		return github.PRThreadPage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	rt := data.Repository.PullRequest.ReviewThreads
	threads := make([]github.PRThread, 0, len(rt.Nodes))
	for i := range rt.Nodes {
		threads = append(threads, mapGQLReviewThread(&rt.Nodes[i]))
	}
	return github.PRThreadPage{
		Threads: threads,
		PageInfo: github.PageInfo{
			EndCursor:   rt.PageInfo.EndCursor,
			HasNextPage: rt.PageInfo.HasNextPage,
			TotalCount:  rt.TotalCount,
		},
	}, nil
}

// SetPullRequestDraft toggles a pull request between draft and ready-for-review.
func (s *Service) SetPullRequestDraft(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, draft bool) (github.PullRequest, error) {
	pr, err := s.GetPullRequest(ctx, ref, acct, number)
	if err != nil {
		return github.PullRequest{}, err
	}
	if pr.IsDraft == draft {
		return pr, nil
	}
	mutation := `mutation($id: ID!) { markPullRequestReadyForReview(input: {pullRequestId: $id}) { pullRequest { id } } }`
	if draft {
		mutation = `mutation($id: ID!) { convertPullRequestToDraft(input: {pullRequestId: $id}) { pullRequest { id } } }`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"id": pr.NativeRef}, nil); err != nil {
		return github.PullRequest{}, err
	}
	return s.GetPullRequest(ctx, ref, acct, number)
}

// SetPullRequestAutoMerge enables or disables auto-merge on a pull request.
func (s *Service) SetPullRequestAutoMerge(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, input github.AutoMergeInput) (github.PullRequest, error) {
	pr, err := s.GetPullRequest(ctx, ref, acct, number)
	if err != nil {
		return github.PullRequest{}, err
	}
	if !input.Enabled {
		const mutation = `mutation($id: ID!) { disablePullRequestAutoMerge(input: {pullRequestId: $id}) { pullRequest { id } } }`
		if err := s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"id": pr.NativeRef}, nil); err != nil {
			return github.PullRequest{}, err
		}
		return s.GetPullRequest(ctx, ref, acct, number)
	}
	const mutation = `
mutation($input: EnablePullRequestAutoMergeInput!) {
  enablePullRequestAutoMerge(input: $input) { pullRequest { id } }
}`
	reqInput := map[string]any{"pullRequestId": pr.NativeRef}
	if input.Method != "" {
		reqInput["mergeMethod"] = strings.ToUpper(string(input.Method))
	}
	if input.CommitTitle != "" {
		reqInput["commitHeadline"] = input.CommitTitle
	}
	if input.CommitMessage != "" {
		reqInput["commitBody"] = input.CommitMessage
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"input": reqInput}, nil); err != nil {
		return github.PullRequest{}, err
	}
	return s.GetPullRequest(ctx, ref, acct, number)
}

// ReplyPRReviewThread adds a reply to an inline code review thread.
func (s *Service) ReplyPRReviewThread(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, _ int, threadNativeRef, body string) (github.PRThreadComment, error) {
	const mutation = `
mutation($threadId: ID!, $body: String!) {
  addPullRequestReviewThreadReply(input: {pullRequestReviewThreadId: $threadId, body: $body}) {
    comment {
      id
      databaseId
      body
      url
      createdAt
      updatedAt
      author { login avatarUrl url __typename }
    }
  }
}`
	var data struct {
		Reply *struct {
			Comment *gqlThreadComment `json:"comment"`
		} `json:"addPullRequestReviewThreadReply"`
	}
	vars := map[string]any{"threadId": threadNativeRef, "body": body}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, vars, &data); err != nil {
		return github.PRThreadComment{}, err
	}
	if data.Reply == nil || data.Reply.Comment == nil {
		return github.PRThreadComment{}, fmt.Errorf("missing reply comment payload: %w", github.ErrUpstreamError)
	}
	return mapGQLThreadComment(data.Reply.Comment), nil
}

// SetPRReviewThreadResolved resolves or unresolves an inline review thread.
func (s *Service) SetPRReviewThreadResolved(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, threadNativeRef string, resolved bool) (github.PRThread, error) {
	mutation := `
mutation($threadId: ID!) {
  resolveReviewThread(input: {threadId: $threadId}) {
    thread { id path line diffSide isResolved isOutdated }
  }
}`
	field := "resolveReviewThread"
	if !resolved {
		mutation = `
mutation($threadId: ID!) {
  unresolveReviewThread(input: {threadId: $threadId}) {
    thread { id path line diffSide isResolved isOutdated }
  }
}`
		field = "unresolveReviewThread"
	}
	var raw map[string]struct {
		Thread *gqlReviewThread `json:"thread"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"threadId": threadNativeRef}, &raw); err != nil {
		return github.PRThread{}, err
	}
	entry, ok := raw[field]
	if !ok || entry.Thread == nil {
		return github.PRThread{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "review thread not found"}
	}
	return mapGQLReviewThread(entry.Thread), nil
}

type gqlUser struct {
	Login     string `json:"login"`
	AvatarURL string `json:"avatarUrl"`
	URL       string `json:"url"`
	Typename  string `json:"__typename"`
}

type gqlPullRequest struct {
	ID               string     `json:"id"`
	Number           int        `json:"number"`
	URL              string     `json:"url"`
	Title            string     `json:"title"`
	Body             string     `json:"body"`
	State            string     `json:"state"`
	IsDraft          bool       `json:"isDraft"`
	BaseRefName      string     `json:"baseRefName"`
	HeadRefName      string     `json:"headRefName"`
	HeadRefOid       string     `json:"headRefOid"`
	Additions        int        `json:"additions"`
	Deletions        int        `json:"deletions"`
	ChangedFiles     int        `json:"changedFiles"`
	Mergeable        string     `json:"mergeable"`
	MergeStateStatus string     `json:"mergeStateStatus"`
	ReviewDecision   string     `json:"reviewDecision"`
	CreatedAt        time.Time  `json:"createdAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
	MergedAt         *time.Time `json:"mergedAt"`
	ClosedAt         *time.Time `json:"closedAt"`
	Author           *gqlUser   `json:"author"`
	AutoMergeRequest *struct {
		MergeMethod string `json:"mergeMethod"`
	} `json:"autoMergeRequest"`
	Comments struct {
		TotalCount int `json:"totalCount"`
	} `json:"comments"`
	Labels struct {
		Nodes []struct {
			Name        string `json:"name"`
			Color       string `json:"color"`
			Description string `json:"description"`
		} `json:"nodes"`
	} `json:"labels"`
	Assignees struct {
		Nodes []gqlUser `json:"nodes"`
	} `json:"assignees"`
	ReviewRequests struct {
		Nodes []struct {
			RequestedReviewer *gqlUser `json:"requestedReviewer"`
		} `json:"nodes"`
	} `json:"reviewRequests"`
	ReviewThreads struct {
		Nodes []struct {
			IsResolved bool `json:"isResolved"`
		} `json:"nodes"`
	} `json:"reviewThreads"`
	Commits struct {
		Nodes []struct {
			Commit struct {
				StatusCheckRollup *struct {
					State string `json:"state"`
				} `json:"statusCheckRollup"`
			} `json:"commit"`
		} `json:"nodes"`
	} `json:"commits"`
}

type gqlThreadComment struct {
	ID         string    `json:"id"`
	DatabaseID int64     `json:"databaseId"`
	Body       string    `json:"body"`
	URL        string    `json:"url"`
	CreatedAt  time.Time `json:"createdAt"`
	UpdatedAt  time.Time `json:"updatedAt"`
	Author     *gqlUser  `json:"author"`
}

type gqlReviewThread struct {
	ID         string `json:"id"`
	Path       string `json:"path"`
	Line       int    `json:"line"`
	DiffSide   string `json:"diffSide"`
	IsResolved bool   `json:"isResolved"`
	IsOutdated bool   `json:"isOutdated"`
	Comments   struct {
		Nodes []gqlThreadComment `json:"nodes"`
	} `json:"comments"`
}

func mapGQLPullRequest(host, owner, repo string, src *gqlPullRequest) github.PullRequest {
	pr := github.PullRequest{
		Host:             host,
		Owner:            owner,
		Repo:             repo,
		Number:           src.Number,
		NativeRef:        src.ID,
		HTMLURL:          src.URL,
		Title:            src.Title,
		Body:             src.Body,
		Status:           normalizePRStatus(src.State, src.MergedAt != nil),
		IsDraft:          src.IsDraft,
		BaseBranch:       src.BaseRefName,
		HeadBranch:       src.HeadRefName,
		HeadSHA:          src.HeadRefOid,
		Additions:        src.Additions,
		Deletions:        src.Deletions,
		ChangedFiles:     src.ChangedFiles,
		Mergeability:     normalizeMergeability(src.Mergeable, src.MergeStateStatus),
		MergeStateStatus: strings.ToLower(src.MergeStateStatus),
		ChecksStatus:     github.ChecksStatusNone,
		ReviewStatus:     normalizeReviewDecisionToStatus(src.ReviewDecision),
		CommentCount:     src.Comments.TotalCount,
		MergedAt:         src.MergedAt,
		ClosedAt:         src.ClosedAt,
		CreatedAt:        src.CreatedAt,
		UpdatedAt:        src.UpdatedAt,
	}
	if src.Author != nil {
		pr.Author = mapGQLUser(src.Author)
	}
	if src.AutoMergeRequest != nil {
		pr.AutoMergeMethod = github.MergeMethod(strings.ToLower(src.AutoMergeRequest.MergeMethod))
	}
	for _, lbl := range src.Labels.Nodes {
		pr.Labels = append(pr.Labels, github.Label{Name: lbl.Name, Color: lbl.Color, Description: lbl.Description})
	}
	for i := range src.Assignees.Nodes {
		pr.Assignees = append(pr.Assignees, mapGQLUser(&src.Assignees.Nodes[i]))
	}
	for _, rr := range src.ReviewRequests.Nodes {
		if rr.RequestedReviewer != nil && rr.RequestedReviewer.Login != "" {
			pr.RequestedReviewers = append(pr.RequestedReviewers, mapGQLUser(rr.RequestedReviewer))
		}
	}
	for _, th := range src.ReviewThreads.Nodes {
		if !th.IsResolved {
			pr.UnresolvedThreadCount++
		}
	}
	if len(src.Commits.Nodes) > 0 && src.Commits.Nodes[0].Commit.StatusCheckRollup != nil {
		pr.ChecksStatus = normalizeRollupState(src.Commits.Nodes[0].Commit.StatusCheckRollup.State)
	}
	return pr
}

func mapGQLReviewThread(src *gqlReviewThread) github.PRThread {
	comments := make([]github.PRThreadComment, 0, len(src.Comments.Nodes))
	for i := range src.Comments.Nodes {
		comments = append(comments, mapGQLThreadComment(&src.Comments.Nodes[i]))
	}
	return github.PRThread{
		NativeRef:  src.ID,
		Path:       src.Path,
		Line:       src.Line,
		Side:       strings.ToLower(src.DiffSide),
		IsResolved: src.IsResolved,
		IsOutdated: src.IsOutdated,
		Comments:   comments,
	}
}

func mapGQLThreadComment(src *gqlThreadComment) github.PRThreadComment {
	out := github.PRThreadComment{
		NativeRef: src.ID,
		ID:        src.DatabaseID,
		Body:      src.Body,
		HTMLURL:   src.URL,
		CreatedAt: src.CreatedAt,
		UpdatedAt: src.UpdatedAt,
	}
	if src.Author != nil {
		out.Author = mapGQLUser(src.Author)
	}
	return out
}

func mapGQLUser(u *gqlUser) github.User {
	return github.User{Login: u.Login, AvatarURL: u.AvatarURL, HTMLURL: u.URL, Type: strings.ToLower(u.Typename)}
}

func normalizePRStatus(state string, merged bool) github.PRStatus {
	if merged || strings.EqualFold(state, "merged") {
		return github.PRStatusMerged
	}
	if strings.EqualFold(state, "closed") {
		return github.PRStatusClosed
	}
	return github.PRStatusOpen
}

func normalizeMergeability(mergeable, mergeState string) github.Mergeability {
	switch strings.ToUpper(mergeable) {
	case "CONFLICTING":
		return github.MergeabilityConflicting
	case "UNKNOWN", "":
		return github.MergeabilityUnknown
	}
	switch strings.ToUpper(mergeState) {
	case "DIRTY":
		return github.MergeabilityConflicting
	case "BEHIND":
		return github.MergeabilityBehind
	case "BLOCKED", "DRAFT":
		return github.MergeabilityBlocked
	case "CLEAN", "HAS_HOOKS", "UNSTABLE":
		return github.MergeabilityMergeable
	default:
		if strings.EqualFold(mergeable, "MERGEABLE") {
			return github.MergeabilityMergeable
		}
		return github.MergeabilityUnknown
	}
}

func normalizeReviewDecisionToStatus(decision string) github.ReviewStatus {
	switch strings.ToUpper(decision) {
	case "APPROVED":
		return github.ReviewStatusApproved
	case "CHANGES_REQUESTED":
		return github.ReviewStatusChangesRequested
	case "REVIEW_REQUIRED":
		return github.ReviewStatusPending
	default:
		return github.ReviewStatusNone
	}
}

func normalizeRollupState(state string) github.ChecksStatus {
	switch strings.ToUpper(state) {
	case "SUCCESS":
		return github.ChecksStatusPassed
	case "FAILURE", "ERROR":
		return github.ChecksStatusFailed
	case "PENDING", "EXPECTED":
		return github.ChecksStatusPending
	default:
		return github.ChecksStatusNone
	}
}
