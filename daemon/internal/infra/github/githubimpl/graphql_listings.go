package githubimpl

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

const gqlPRRowFragment = `
fragment PullRequestRow on PullRequest {
  id
  number
  url
  title
  state
  isDraft
  baseRefName
  headRefName
  headRefOid
  mergeable
  mergeStateStatus
  reviewDecision
  additions @include(if: $stats)
  deletions @include(if: $stats)
  changedFiles @include(if: $stats)
  createdAt
  updatedAt
  mergedAt
  closedAt
  repository { nameWithOwner }
  author { login avatarUrl url __typename ... on User { name } }
  autoMergeRequest { mergeMethod }
  comments { totalCount }
  labels(first: 20) { nodes { name color description } }
  assignees(first: 20) { nodes { login avatarUrl url ... on User { name } } }
  reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login avatarUrl url name } } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
}`

func canUseGraphQLPRList(filter *github.ListPRFilter) bool {
	if filter.Page.Page > 1 && strings.TrimSpace(filter.Cursor) == "" {
		return false
	}
	sortKey := strings.ToLower(strings.TrimSpace(filter.Sort))
	return sortKey == "" || sortKey == "created" || sortKey == "updated"
}

func (s *Service) listPullRequestsGraphQL(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, filter *github.ListPRFilter) (github.PullRequestPage, error) {
	limit := filter.Page.PerPage
	if limit <= 0 {
		limit = defaultPerPage
	}
	if limit > maxPerPage {
		limit = maxPerPage
	}
	const query = gqlPRRowFragment + `
query($owner: String!, $repo: String!, $first: Int!, $after: String, $states: [PullRequestState!], $head: String, $base: String, $orderBy: IssueOrder, $stats: Boolean!) {
  repository(owner: $owner, name: $repo) {
    pullRequests(first: $first, after: $after, states: $states, headRefName: $head, baseRefName: $base, orderBy: $orderBy) {
      totalCount
      pageInfo { endCursor hasNextPage }
      nodes { ...PullRequestRow }
    }
  }
}`
	vars := buildListPRGraphQLVars(ref, filter, limit)
	var data struct {
		Repository *struct {
			PullRequests struct {
				TotalCount int `json:"totalCount"`
				PageInfo   struct {
					EndCursor   string `json:"endCursor"`
					HasNextPage bool   `json:"hasNextPage"`
				} `json:"pageInfo"`
				Nodes []gqlPullRequest `json:"nodes"`
			} `json:"pullRequests"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.PullRequestPage{}, err
	}
	if data.Repository == nil {
		return github.PullRequestPage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "repository not found"}
	}
	host := normalizeHost(ref.Host)
	conn := data.Repository.PullRequests
	prs := make([]github.PullRequest, 0, len(conn.Nodes))
	for i := range conn.Nodes {
		prs = append(prs, mapGQLPullRequest(host, ref.Owner, ref.Repo, &conn.Nodes[i]))
	}
	return github.PullRequestPage{
		PullRequests: prs,
		PageInfo: github.PageInfo{
			EndCursor:   conn.PageInfo.EndCursor,
			HasNextPage: conn.PageInfo.HasNextPage,
			TotalCount:  conn.TotalCount,
		},
	}, nil
}

func buildListPRGraphQLVars(ref github.RepoRef, filter *github.ListPRFilter, limit int) map[string]any {
	orderField := "UPDATED_AT"
	if strings.EqualFold(strings.TrimSpace(filter.Sort), "created") {
		orderField = "CREATED_AT"
	}
	orderDir := "DESC"
	if strings.EqualFold(strings.TrimSpace(filter.Direction), "asc") {
		orderDir = "ASC"
	}
	vars := map[string]any{
		"owner":   ref.Owner,
		"repo":    ref.Repo,
		"first":   limit,
		"stats":   filter.IncludeStats,
		"orderBy": map[string]any{"field": orderField, "direction": orderDir},
	}
	if c := strings.TrimSpace(filter.Cursor); c != "" {
		vars["after"] = c
	}
	if states := prStatesForFilter(filter.Status); len(states) > 0 {
		vars["states"] = states
	}
	if head := strings.TrimSpace(filter.HeadBranch); head != "" {
		if _, branch, ok := strings.Cut(head, ":"); ok {
			head = branch
		}
		vars["head"] = head
	}
	if base := strings.TrimSpace(filter.BaseBranch); base != "" {
		vars["base"] = base
	}
	return vars
}

func prStatesForFilter(status string) []string {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "", "open":
		return []string{"OPEN"}
	case "closed":
		return []string{"CLOSED", "MERGED"}
	case "merged":
		return []string{"MERGED"}
	default:
		return nil
	}
}

// SearchPullRequests runs a cross-repository or account-scoped pull request search via GraphQL.
func (s *Service) SearchPullRequests(ctx context.Context, acct github.AccountSelector, input *github.SearchPRInput) (github.PullRequestPage, error) {
	if input == nil {
		input = &github.SearchPRInput{}
	}
	limit := input.Limit
	if limit <= 0 {
		limit = 50
	}
	if limit > maxPerPage {
		limit = maxPerPage
	}
	const query = gqlPRRowFragment + `
query($q: String!, $first: Int!, $after: String, $stats: Boolean!) {
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount
    pageInfo { endCursor hasNextPage }
    nodes { ...PullRequestRow }
  }
}`
	host := normalizeHost(input.Host)
	vars := map[string]any{
		"q":     buildPRSearchQuery(input),
		"first": limit,
		"stats": input.IncludeStats,
	}
	if c := strings.TrimSpace(input.Cursor); c != "" {
		vars["after"] = c
	}
	var data struct {
		Search struct {
			IssueCount int `json:"issueCount"`
			PageInfo   struct {
				EndCursor   string `json:"endCursor"`
				HasNextPage bool   `json:"hasNextPage"`
			} `json:"pageInfo"`
			Nodes []gqlPullRequest `json:"nodes"`
		} `json:"search"`
	}
	if err := s.doGraphQL(ctx, host, acct, query, vars, &data); err != nil {
		return github.PullRequestPage{}, err
	}
	prs := make([]github.PullRequest, 0, len(data.Search.Nodes))
	for i := range data.Search.Nodes {
		node := &data.Search.Nodes[i]
		if node.Number <= 0 {
			continue
		}
		prs = append(prs, mapGQLPullRequest(host, "", "", node))
	}
	return github.PullRequestPage{
		PullRequests: prs,
		PageInfo: github.PageInfo{
			EndCursor:   data.Search.PageInfo.EndCursor,
			HasNextPage: data.Search.PageInfo.HasNextPage,
			TotalCount:  data.Search.IssueCount,
		},
	}, nil
}

func buildPRSearchQuery(input *github.SearchPRInput) string {
	parts := []string{"is:pr"}
	for _, r := range input.Repos {
		if r.Owner != "" && r.Repo != "" {
			parts = append(parts, fmt.Sprintf("repo:%s/%s", r.Owner, r.Repo))
		}
	}
	parts = appendStatusSearchQualifier(parts, input.Status)
	parts = appendInvolvementSearchQualifier(parts, input.Involvement)
	if author := sanitizeSearchToken(input.Author); author != "" {
		parts = append(parts, "author:"+author)
	}
	for _, lbl := range input.Labels {
		if clean := sanitizeSearchFreeText(lbl); clean != "" {
			parts = append(parts, fmt.Sprintf("label:%q", clean))
		}
	}
	parts = appendReviewAndDraftQualifiers(parts, input.ReviewStatus, input.Draft)
	parts = appendSortSearchQualifier(parts, input.Sort, input.Direction)
	if q := sanitizeSearchFreeText(input.Query); q != "" {
		parts = append(parts, q)
	}
	return strings.Join(parts, " ")
}

func appendStatusSearchQualifier(parts []string, status string) []string {
	switch strings.ToLower(strings.TrimSpace(status)) {
	case "", "open":
		return append(parts, "is:open")
	case "closed":
		return append(parts, "is:closed")
	case "merged":
		return append(parts, "is:merged")
	default:
		return parts
	}
}

func appendInvolvementSearchQualifier(parts []string, involvement string) []string {
	switch strings.ToLower(strings.TrimSpace(involvement)) {
	case "authored":
		return append(parts, "author:@me")
	case "review_requested":
		return append(parts, "review-requested:@me")
	case "involved":
		return append(parts, "involves:@me")
	default:
		return parts
	}
}

func appendReviewAndDraftQualifiers(parts []string, reviewStatus, draft string) []string {
	switch strings.ToLower(strings.TrimSpace(reviewStatus)) {
	case "approved":
		parts = append(parts, "review:approved")
	case "changes_requested":
		parts = append(parts, "review:changes_requested")
	case "pending":
		parts = append(parts, "review:required")
	case "none":
		parts = append(parts, "review:none")
	}
	switch strings.ToLower(strings.TrimSpace(draft)) {
	case "draft":
		parts = append(parts, "draft:true")
	case "ready":
		parts = append(parts, "draft:false")
	}
	return parts
}

func appendSortSearchQualifier(parts []string, sortField, dir string) []string {
	field := "updated"
	if strings.EqualFold(strings.TrimSpace(sortField), "created") {
		field = "created"
	}
	order := "desc"
	if strings.EqualFold(strings.TrimSpace(dir), "asc") {
		order = "asc"
	}
	return append(parts, fmt.Sprintf("sort:%s-%s", field, order))
}

func sanitizeSearchToken(raw string) string {
	return strings.Map(func(r rune) rune {
		if r <= ' ' || r == '"' {
			return -1
		}
		return r
	}, strings.TrimSpace(raw))
}

func sanitizeSearchFreeText(raw string) string {
	clean := strings.TrimSpace(raw)
	clean = strings.ReplaceAll(clean, "\n", " ")
	return strings.ReplaceAll(clean, "\r", " ")
}

type gqlCheckContext struct {
	Typename    string     `json:"__typename"`
	ID          string     `json:"id"`
	DatabaseID  int64      `json:"databaseId"`
	Name        string     `json:"name"`
	Status      string     `json:"status"`
	Conclusion  string     `json:"conclusion"`
	DetailsURL  string     `json:"detailsUrl"`
	StartedAt   *time.Time `json:"startedAt"`
	CompletedAt *time.Time `json:"completedAt"`
	IsRequired  bool       `json:"isRequired"`
	CheckSuite  *struct {
		DatabaseID  int64 `json:"databaseId"`
		WorkflowRun *struct {
			DatabaseID int64 `json:"databaseId"`
			Workflow   *struct {
				Name string `json:"name"`
			} `json:"workflow"`
		} `json:"workflowRun"`
	} `json:"checkSuite"`
	// StatusContext fields:
	Context     string     `json:"context"`
	State       string     `json:"state"`
	TargetURL   string     `json:"targetUrl"`
	Description string     `json:"description"`
	CreatedAt   *time.Time `json:"createdAt"`
}

func (s *Service) listPRChecksGraphQL(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (github.PRChecksSummary, error) {
	host := normalizeHost(ref.Host)
	includeRequired := !s.hostLacksIsRequired(host)
	summary, err := s.fetchPRChecksGraphQLPages(ctx, ref, acct, number, includeRequired)
	if err != nil && includeRequired && isUnsupportedFeatureError(err) {
		s.markHostLacksIsRequired(host)
		return s.fetchPRChecksGraphQLPages(ctx, ref, acct, number, false)
	}
	return summary, err
}

const prChecksGraphQLQuery = `
query($owner: String!, $repo: String!, $number: Int!, $required: Boolean!, $after: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      headRefOid
      commits(last: 1) {
        nodes {
          commit {
            statusCheckRollup {
              contexts(first: 100, after: $after) {
                pageInfo { endCursor hasNextPage }
                nodes {
                  __typename
                  ... on CheckRun {
                    id
                    databaseId
                    name
                    status
                    conclusion
                    detailsUrl
                    startedAt
                    completedAt
                    isRequired(pullRequestNumber: $number) @include(if: $required)
                    checkSuite {
                      databaseId
                      workflowRun {
                        databaseId
                        workflow { name }
                      }
                    }
                  }
                  ... on StatusContext {
                    id
                    context
                    state
                    targetUrl
                    description
                    createdAt
                    isRequired(pullRequestNumber: $number) @include(if: $required)
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}`

type gqlChecksPageResponse struct {
	Repository *struct {
		PullRequest *struct {
			HeadRefOid string `json:"headRefOid"`
			Commits    struct {
				Nodes []struct {
					Commit struct {
						StatusCheckRollup *struct {
							Contexts struct {
								PageInfo struct {
									EndCursor   string `json:"endCursor"`
									HasNextPage bool   `json:"hasNextPage"`
								} `json:"pageInfo"`
								Nodes []gqlCheckContext `json:"nodes"`
							} `json:"contexts"`
						} `json:"statusCheckRollup"`
					} `json:"commit"`
				} `json:"nodes"`
			} `json:"commits"`
		} `json:"pullRequest"`
	} `json:"repository"`
}

func (s *Service) fetchPRChecksGraphQLPages(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, includeRequired bool) (github.PRChecksSummary, error) {
	var headSHA string
	var checks []github.CheckRun
	cursor := ""
	for range 5 {
		vars := map[string]any{
			"owner":    ref.Owner,
			"repo":     ref.Repo,
			"number":   number,
			"required": includeRequired,
		}
		if cursor != "" {
			vars["after"] = cursor
		}
		var data gqlChecksPageResponse
		if err := s.doGraphQL(ctx, ref.Host, acct, prChecksGraphQLQuery, vars, &data); err != nil {
			return github.PRChecksSummary{}, err
		}
		if data.Repository == nil || data.Repository.PullRequest == nil {
			return github.PRChecksSummary{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
		}
		pr := data.Repository.PullRequest
		headSHA = pr.HeadRefOid
		if len(pr.Commits.Nodes) == 0 || pr.Commits.Nodes[0].Commit.StatusCheckRollup == nil {
			break
		}
		ctxs := pr.Commits.Nodes[0].Commit.StatusCheckRollup.Contexts
		for i := range ctxs.Nodes {
			if item, ok := mapGQLCheckContext(&ctxs.Nodes[i]); ok {
				checks = append(checks, item)
			}
		}
		if !ctxs.PageInfo.HasNextPage || ctxs.PageInfo.EndCursor == "" {
			break
		}
		cursor = ctxs.PageInfo.EndCursor
	}
	return github.PRChecksSummary{
		HeadSHA:      headSHA,
		ChecksStatus: aggregateChecksStatus(checks),
		Checks:       checks,
	}, nil
}

func mapGQLCheckContext(src *gqlCheckContext) (github.CheckRun, bool) {
	switch src.Typename {
	case "CheckRun":
		var suiteID, runID int64
		var workflowName string
		if src.CheckSuite != nil {
			suiteID = src.CheckSuite.DatabaseID
			if src.CheckSuite.WorkflowRun != nil {
				runID = src.CheckSuite.WorkflowRun.DatabaseID
				if src.CheckSuite.WorkflowRun.Workflow != nil {
					workflowName = src.CheckSuite.WorkflowRun.Workflow.Name
				}
			}
		}
		return github.CheckRun{
			Kind:          github.CheckKindCheckRun,
			NativeRef:     src.ID,
			JobID:         src.DatabaseID,
			CheckSuiteID:  suiteID,
			WorkflowRunID: runID,
			Name:          src.Name,
			WorkflowName:  workflowName,
			Status:        strings.ToLower(src.Status),
			Conclusion:    strings.ToLower(src.Conclusion),
			DetailsURL:    src.DetailsURL,
			IsRequired:    src.IsRequired,
			StartedAt:     src.StartedAt,
			CompletedAt:   src.CompletedAt,
		}, true
	case "StatusContext":
		status, conclusion := mapCommitStatus(src.State)
		return github.CheckRun{
			Kind:        github.CheckKindStatusContext,
			NativeRef:   src.ID,
			Name:        src.Context,
			Status:      status,
			Conclusion:  conclusion,
			DetailsURL:  src.TargetURL,
			Description: src.Description,
			IsRequired:  src.IsRequired,
			StartedAt:   src.CreatedAt,
		}, true
	default:
		return github.CheckRun{}, false
	}
}

func (s *Service) hostLacksIsRequired(host string) bool {
	s.ghesCapsMu.Lock()
	defer s.ghesCapsMu.Unlock()
	return s.noIsRequiredHosts[host]
}

func (s *Service) markHostLacksIsRequired(host string) {
	s.ghesCapsMu.Lock()
	defer s.ghesCapsMu.Unlock()
	s.noIsRequiredHosts[host] = true
}

func isUnsupportedFeatureError(err error) bool {
	var apiErr *github.APIError
	return errors.As(err, &apiErr) && apiErr.Kind == "feature_unsupported"
}
