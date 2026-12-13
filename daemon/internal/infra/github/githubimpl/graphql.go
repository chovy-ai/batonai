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
		if strings.Contains(lower, "doesn't exist on type") || strings.Contains(lower, "unknown field") {
			return &github.APIError{StatusCode: http.StatusNotImplemented, Kind: "feature_unsupported", Message: first.Message}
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
query($owner: String!, $repo: String!, $number: Int!, $headRef: String!) {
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
      viewerCanUpdate
      viewerDidAuthor
      viewerCanUpdateBranch
      isCrossRepository
      createdAt
      updatedAt
      mergedAt
      closedAt
      author { login avatarUrl url __typename ... on User { name } }
      mergedBy { login avatarUrl url __typename ... on User { name } }
      headRepositoryOwner { login }
      headRepository { viewerPermission }
      headRef { id }
      baseRef { compare(headRef: $headRef) { behindBy } }
      autoMergeRequest { mergeMethod }
      comments { totalCount }
      labels(first: 50) { nodes { name color description } }
      assignees(first: 20) { nodes { login avatarUrl url ... on User { name } } }
      reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login avatarUrl url name } } } }
      reviewThreads(first: 100) { nodes { isResolved } }
      commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
      reactionGroups {
        content
        viewerHasReacted
        reactors(first: 10) {
          totalCount
          nodes {
            ... on User { login }
            ... on Bot { login }
          }
        }
      }
    }
  }
}`
	var data struct {
		Repository *struct {
			PullRequest *gqlPullRequest `json:"pullRequest"`
		} `json:"repository"`
	}
	vars := map[string]any{
		"owner":   ref.Owner,
		"repo":    ref.Repo,
		"number":  number,
		"headRef": fmt.Sprintf("refs/pull/%d/head", number),
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.PullRequest{}, err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil {
		return github.PullRequest{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	return mapGQLPullRequest(normalizeHost(ref.Host), ref.Owner, ref.Repo, data.Repository.PullRequest), nil
}

const listPRThreadsQuery = `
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
          originalLine
          startLine
          originalStartLine
          diffSide
          startDiffSide
          isResolved
          isOutdated
          comments(first: 50) {
            nodes {
              id
              databaseId
              body
              url
              diffHunk
              isMinimized
              createdAt
              updatedAt
              commit { oid }
              author { login avatarUrl url __typename ... on User { name } }
              reactionGroups {
                content
                viewerHasReacted
                reactors(first: 10) {
                  totalCount
                  nodes { ... on User { login } ... on Bot { login } }
                }
              }
            }
          }
        }
      }
    }
  }
}`

// ListPRThreads fetches cursor-paginated inline review threads for a pull request.
func (s *Service) ListPRThreads(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, cursor string, limit int) (github.PRThreadPage, error) {
	if limit <= 0 {
		limit = defaultPerPage
	}
	if limit > maxPerPage {
		limit = maxPerPage
	}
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
	if err := s.doGraphQL(ctx, ref.Host, acct, listPRThreadsQuery, vars, &data); err != nil {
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
	const threadSelection = `{
      id path line originalLine startLine originalStartLine diffSide startDiffSide isResolved isOutdated
      comments(first: 50) {
        nodes {
          id databaseId body url diffHunk isMinimized createdAt updatedAt
          commit { oid }
          author { login avatarUrl url __typename ... on User { name } }
        }
      }
    }`
	field := "resolveReviewThread"
	if !resolved {
		field = "unresolveReviewThread"
	}
	mutation := fmt.Sprintf("mutation($threadId: ID!) { %s(input: {threadId: $threadId}) { thread %s } }", field, threadSelection)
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
	Name      string `json:"name"`
	Typename  string `json:"__typename"`
}

type gqlReactionGroup struct {
	Content          string `json:"content"`
	ViewerHasReacted bool   `json:"viewerHasReacted"`
	Reactors         struct {
		TotalCount int `json:"totalCount"`
		Nodes      []struct {
			Login string `json:"login"`
		} `json:"nodes"`
	} `json:"reactors"`
}

type gqlPullRequest struct {
	ID                    string     `json:"id"`
	Number                int        `json:"number"`
	URL                   string     `json:"url"`
	Title                 string     `json:"title"`
	Body                  string     `json:"body"`
	State                 string     `json:"state"`
	IsDraft               bool       `json:"isDraft"`
	BaseRefName           string     `json:"baseRefName"`
	HeadRefName           string     `json:"headRefName"`
	HeadRefOid            string     `json:"headRefOid"`
	Additions             int        `json:"additions"`
	Deletions             int        `json:"deletions"`
	ChangedFiles          int        `json:"changedFiles"`
	Mergeable             string     `json:"mergeable"`
	MergeStateStatus      string     `json:"mergeStateStatus"`
	ReviewDecision        string     `json:"reviewDecision"`
	ViewerCanUpdate       bool       `json:"viewerCanUpdate"`
	ViewerDidAuthor       bool       `json:"viewerDidAuthor"`
	ViewerCanUpdateBranch bool       `json:"viewerCanUpdateBranch"`
	IsCrossRepository     bool       `json:"isCrossRepository"`
	CreatedAt             time.Time  `json:"createdAt"`
	UpdatedAt             time.Time  `json:"updatedAt"`
	MergedAt              *time.Time `json:"mergedAt"`
	ClosedAt              *time.Time `json:"closedAt"`
	Author                *gqlUser   `json:"author"`
	MergedBy              *gqlUser   `json:"mergedBy"`
	Repository            *struct {
		NameWithOwner string `json:"nameWithOwner"`
	} `json:"repository"`
	HeadRepositoryOwner *struct {
		Login string `json:"login"`
	} `json:"headRepositoryOwner"`
	HeadRepository *struct {
		ViewerPermission string `json:"viewerPermission"`
	} `json:"headRepository"`
	HeadRef *struct {
		ID string `json:"id"`
	} `json:"headRef"`
	BaseRef *struct {
		Compare *struct {
			BehindBy int `json:"behindBy"`
		} `json:"compare"`
	} `json:"baseRef"`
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
	ReactionGroups []gqlReactionGroup `json:"reactionGroups"`
}

type gqlThreadComment struct {
	ID          string    `json:"id"`
	DatabaseID  int64     `json:"databaseId"`
	Body        string    `json:"body"`
	URL         string    `json:"url"`
	DiffHunk    string    `json:"diffHunk"`
	IsMinimized bool      `json:"isMinimized"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
	Commit      *struct {
		Oid string `json:"oid"`
	} `json:"commit"`
	Author         *gqlUser           `json:"author"`
	ReactionGroups []gqlReactionGroup `json:"reactionGroups"`
}

type gqlReviewThread struct {
	ID                string `json:"id"`
	Path              string `json:"path"`
	Line              int    `json:"line"`
	OriginalLine      int    `json:"originalLine"`
	StartLine         int    `json:"startLine"`
	OriginalStartLine int    `json:"originalStartLine"`
	DiffSide          string `json:"diffSide"`
	StartDiffSide     string `json:"startDiffSide"`
	IsResolved        bool   `json:"isResolved"`
	IsOutdated        bool   `json:"isOutdated"`
	Comments          struct {
		Nodes []gqlThreadComment `json:"nodes"`
	} `json:"comments"`
}

func mapGQLPullRequest(host, owner, repo string, src *gqlPullRequest) github.PullRequest {
	if (owner == "" || repo == "") && src.Repository != nil {
		if o, r, ok := strings.Cut(src.Repository.NameWithOwner, "/"); ok {
			owner, repo = o, r
		}
	}
	pr := github.PullRequest{
		Host:                  host,
		Owner:                 owner,
		Repo:                  repo,
		Number:                src.Number,
		NativeRef:             src.ID,
		HTMLURL:               src.URL,
		Title:                 src.Title,
		Body:                  src.Body,
		Status:                normalizePRStatus(src.State, src.MergedAt != nil),
		IsDraft:               src.IsDraft,
		BaseBranch:            src.BaseRefName,
		HeadBranch:            src.HeadRefName,
		HeadSHA:               src.HeadRefOid,
		Additions:             src.Additions,
		Deletions:             src.Deletions,
		ChangedFiles:          src.ChangedFiles,
		Mergeability:          normalizeMergeability(src.Mergeable, src.MergeStateStatus),
		MergeStateStatus:      strings.ToLower(src.MergeStateStatus),
		ChecksStatus:          github.ChecksStatusNone,
		ReviewStatus:          normalizeReviewDecisionToStatus(src.ReviewDecision),
		CommentCount:          src.Comments.TotalCount,
		MergedAt:              src.MergedAt,
		ClosedAt:              src.ClosedAt,
		CreatedAt:             src.CreatedAt,
		UpdatedAt:             src.UpdatedAt,
		ViewerCanUpdate:       src.ViewerCanUpdate,
		ViewerDidAuthor:       src.ViewerDidAuthor,
		ViewerCanUpdateBranch: src.ViewerCanUpdateBranch,
		IsCrossRepository:     src.IsCrossRepository,
		ReactionGroups:        mapGQLReactionGroups(src.ReactionGroups),
	}
	applyGQLPullRequestRelations(&pr, src)
	return pr
}

func applyGQLPullRequestRelations(pr *github.PullRequest, src *gqlPullRequest) {
	applyGQLPullRequestMeta(pr, src)
	applyGQLPullRequestLists(pr, src)
}

func applyGQLPullRequestMeta(pr *github.PullRequest, src *gqlPullRequest) {
	if src.Author != nil {
		pr.Author = mapGQLUser(src.Author)
	}
	if src.MergedBy != nil && src.MergedBy.Login != "" {
		mb := mapGQLUser(src.MergedBy)
		pr.MergedBy = &mb
	}
	if src.HeadRepositoryOwner != nil {
		pr.HeadRepoOwner = src.HeadRepositoryOwner.Login
	}
	if src.BaseRef != nil && src.BaseRef.Compare != nil {
		pr.BehindBy = src.BaseRef.Compare.BehindBy
	}
	if src.HeadRef != nil && src.HeadRef.ID != "" && src.HeadRepository != nil {
		perm := strings.ToUpper(src.HeadRepository.ViewerPermission)
		pr.HeadBranchDeletable = perm == "ADMIN" || perm == "MAINTAIN" || perm == "WRITE"
	}
	if src.AutoMergeRequest != nil {
		pr.AutoMergeMethod = github.MergeMethod(strings.ToLower(src.AutoMergeRequest.MergeMethod))
	}
}

func applyGQLPullRequestLists(pr *github.PullRequest, src *gqlPullRequest) {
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
}

func mapGQLReviewThread(src *gqlReviewThread) github.PRThread {
	comments := make([]github.PRThreadComment, 0, len(src.Comments.Nodes))
	var diffHunk, commitID string
	for i := range src.Comments.Nodes {
		node := &src.Comments.Nodes[i]
		if diffHunk == "" && node.DiffHunk != "" {
			diffHunk = node.DiffHunk
		}
		if commitID == "" && node.Commit != nil && node.Commit.Oid != "" {
			commitID = node.Commit.Oid
		}
		comments = append(comments, mapGQLThreadComment(node))
	}
	return github.PRThread{
		NativeRef:         src.ID,
		Path:              src.Path,
		Line:              src.Line,
		Side:              strings.ToLower(src.DiffSide),
		OriginalLine:      src.OriginalLine,
		StartLine:         src.StartLine,
		StartSide:         strings.ToLower(src.StartDiffSide),
		OriginalStartLine: src.OriginalStartLine,
		DiffHunk:          diffHunk,
		CommitID:          commitID,
		IsResolved:        src.IsResolved,
		IsOutdated:        src.IsOutdated,
		Comments:          comments,
	}
}

func mapGQLThreadComment(src *gqlThreadComment) github.PRThreadComment {
	out := github.PRThreadComment{
		NativeRef:      src.ID,
		ID:             src.DatabaseID,
		Body:           src.Body,
		HTMLURL:        src.URL,
		CreatedAt:      src.CreatedAt,
		UpdatedAt:      src.UpdatedAt,
		IsMinimized:    src.IsMinimized,
		ReactionGroups: mapGQLReactionGroups(src.ReactionGroups),
	}
	if src.Author != nil {
		out.Author = mapGQLUser(src.Author)
	}
	return out
}

func mapGQLUser(u *gqlUser) github.User {
	return github.User{
		Login:     u.Login,
		AvatarURL: u.AvatarURL,
		HTMLURL:   u.URL,
		Name:      u.Name,
		Type:      strings.ToLower(u.Typename),
	}
}

func mapGQLReactionGroups(groups []gqlReactionGroup) []github.ReactionGroup {
	if len(groups) == 0 {
		return nil
	}
	out := make([]github.ReactionGroup, 0, len(groups))
	for i := range groups {
		g := &groups[i]
		if g.Reactors.TotalCount <= 0 {
			continue
		}
		logins := make([]string, 0, len(g.Reactors.Nodes))
		for _, n := range g.Reactors.Nodes {
			if n.Login != "" {
				logins = append(logins, n.Login)
			}
		}
		out = append(out, github.ReactionGroup{
			Content:          github.ReactionContent(strings.ToLower(g.Content)),
			TotalCount:       g.Reactors.TotalCount,
			ViewerHasReacted: g.ViewerHasReacted,
			SampleLogins:     logins,
		})
	}
	return out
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
