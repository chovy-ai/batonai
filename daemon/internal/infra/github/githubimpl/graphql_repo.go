package githubimpl

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

// ListRepoBranches lists Git branches on a repository via GraphQL with optional substring filtering.
func (s *Service) ListRepoBranches(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, queryStr, cursor string, limit int) (github.BranchPage, error) {
	if limit <= 0 || limit > maxPerPage {
		limit = 50
	}
	const query = `
query($owner: String!, $repo: String!, $first: Int!, $after: String, $query: String) {
  repository(owner: $owner, name: $repo) {
    defaultBranchRef { name }
    refs(refPrefix: "refs/heads/", first: $first, after: $after, query: $query, orderBy: {field: TAG_COMMIT_DATE, direction: DESC}) {
      totalCount
      pageInfo { endCursor hasNextPage }
      nodes {
        name
        target { oid }
        branchProtectionRule { id }
      }
    }
  }
}`
	vars := map[string]any{"owner": ref.Owner, "repo": ref.Repo, "first": limit}
	if c := strings.TrimSpace(cursor); c != "" {
		vars["after"] = c
	}
	if q := strings.TrimSpace(queryStr); q != "" {
		vars["query"] = q
	}
	var data struct {
		Repository *struct {
			DefaultBranchRef *struct {
				Name string `json:"name"`
			} `json:"defaultBranchRef"`
			Refs struct {
				TotalCount int `json:"totalCount"`
				PageInfo   struct {
					EndCursor   string `json:"endCursor"`
					HasNextPage bool   `json:"hasNextPage"`
				} `json:"pageInfo"`
				Nodes []struct {
					Name   string `json:"name"`
					Target *struct {
						Oid string `json:"oid"`
					} `json:"target"`
					BranchProtectionRule *struct {
						ID string `json:"id"`
					} `json:"branchProtectionRule"`
				} `json:"nodes"`
			} `json:"refs"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.BranchPage{}, err
	}
	if data.Repository == nil {
		return github.BranchPage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "repository not found"}
	}
	defaultName := ""
	if data.Repository.DefaultBranchRef != nil {
		defaultName = data.Repository.DefaultBranchRef.Name
	}
	branches := make([]github.Branch, 0, len(data.Repository.Refs.Nodes))
	for _, n := range data.Repository.Refs.Nodes {
		sha := ""
		if n.Target != nil {
			sha = n.Target.Oid
		}
		branches = append(branches, github.Branch{
			Name:        n.Name,
			HeadSHA:     sha,
			IsDefault:   n.Name == defaultName,
			IsProtected: n.BranchProtectionRule != nil && n.BranchProtectionRule.ID != "",
		})
	}
	return github.BranchPage{
		Branches: branches,
		PageInfo: github.PageInfo{
			EndCursor:   data.Repository.Refs.PageInfo.EndCursor,
			HasNextPage: data.Repository.Refs.PageInfo.HasNextPage,
			TotalCount:  data.Repository.Refs.TotalCount,
		},
	}, nil
}

type gqlReviewerNode struct {
	Typename      string `json:"__typename"`
	Login         string `json:"login"`
	Name          string `json:"name"`
	AvatarURL     string `json:"avatarUrl"`
	CombinedSlug  string `json:"combinedSlug"`
	TeamName      string `json:"teamName"`
	TeamAvatarURL string `json:"teamAvatarUrl"`
}

const listRepoReviewersQuery = `
query($owner: String!, $repo: String!, $first: Int!, $query: String, $withPR: Boolean!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    assignableUsers(first: $first, query: $query) {
      pageInfo { endCursor hasNextPage }
      nodes { login name avatarUrl __typename }
    }
    pullRequest(number: $number) @include(if: $withPR) {
      author { login }
      reviewRequests(first: 100) {
        nodes {
          requestedReviewer {
            __typename
            ... on User { login name avatarUrl }
            ... on Bot { login avatarUrl }
            ... on Team { combinedSlug teamName: name teamAvatarUrl: avatarUrl }
          }
        }
      }
    }
  }
}`

// ListRepoReviewers lists assignable reviewer candidates and (when prNumber > 0) marks existing review requests.
func (s *Service) ListRepoReviewers(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, prNumber int, queryStr string, limit int) (github.ReviewerCandidatePage, error) {
	if limit <= 0 || limit > maxPerPage {
		limit = 50
	}
	vars := map[string]any{
		"owner":  ref.Owner,
		"repo":   ref.Repo,
		"first":  limit,
		"withPR": prNumber > 0,
		"number": max(prNumber, 1),
	}
	if q := strings.TrimSpace(queryStr); q != "" {
		vars["query"] = q
	}
	var data struct {
		Repository *struct {
			AssignableUsers struct {
				PageInfo struct {
					EndCursor   string `json:"endCursor"`
					HasNextPage bool   `json:"hasNextPage"`
				} `json:"pageInfo"`
				Nodes []gqlReviewerNode `json:"nodes"`
			} `json:"assignableUsers"`
			PullRequest *struct {
				Author *struct {
					Login string `json:"login"`
				} `json:"author"`
				ReviewRequests struct {
					Nodes []struct {
						RequestedReviewer *gqlReviewerNode `json:"requestedReviewer"`
					} `json:"nodes"`
				} `json:"reviewRequests"`
			} `json:"pullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, listRepoReviewersQuery, vars, &data); err != nil {
		return github.ReviewerCandidatePage{}, err
	}
	if data.Repository == nil {
		return github.ReviewerCandidatePage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "repository not found"}
	}
	authorLogin := ""
	requested := make(map[string]github.ReviewerCandidate)
	if data.Repository.PullRequest != nil {
		if data.Repository.PullRequest.Author != nil {
			authorLogin = strings.ToLower(data.Repository.PullRequest.Author.Login)
		}
		for _, rr := range data.Repository.PullRequest.ReviewRequests.Nodes {
			if cand, ok := mapGQLReviewerCandidate(rr.RequestedReviewer, true); ok {
				requested[strings.ToLower(cand.Login)] = cand
			}
		}
	}
	candidates := mergeReviewerCandidates(data.Repository.AssignableUsers.Nodes, requested, authorLogin)
	return github.ReviewerCandidatePage{
		Candidates: candidates,
		PageInfo: github.PageInfo{
			EndCursor:   data.Repository.AssignableUsers.PageInfo.EndCursor,
			HasNextPage: data.Repository.AssignableUsers.PageInfo.HasNextPage,
		},
	}, nil
}

func mapGQLReviewerCandidate(src *gqlReviewerNode, alreadyRequested bool) (github.ReviewerCandidate, bool) {
	if src == nil {
		return github.ReviewerCandidate{}, false
	}
	if src.Typename == "Team" || src.CombinedSlug != "" {
		if src.CombinedSlug == "" {
			return github.ReviewerCandidate{}, false
		}
		return github.ReviewerCandidate{
			Kind:             "team",
			Login:            src.CombinedSlug,
			DisplayName:      src.TeamName,
			AvatarURL:        src.TeamAvatarURL,
			AlreadyRequested: alreadyRequested,
		}, true
	}
	if src.Login == "" {
		return github.ReviewerCandidate{}, false
	}
	kind := "user"
	if strings.EqualFold(src.Typename, "Bot") {
		kind = "bot"
	}
	return github.ReviewerCandidate{
		Kind:             kind,
		Login:            src.Login,
		DisplayName:      src.Name,
		AvatarURL:        src.AvatarURL,
		AlreadyRequested: alreadyRequested,
	}, true
}

func mergeReviewerCandidates(assignable []gqlReviewerNode, requested map[string]github.ReviewerCandidate, authorLogin string) []github.ReviewerCandidate {
	seen := make(map[string]bool, len(assignable)+len(requested))
	out := make([]github.ReviewerCandidate, 0, len(assignable)+len(requested))
	for _, cand := range requested {
		key := strings.ToLower(cand.Login)
		if key == authorLogin || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, cand)
	}
	for i := range assignable {
		cand, ok := mapGQLReviewerCandidate(&assignable[i], false)
		if !ok {
			continue
		}
		key := strings.ToLower(cand.Login)
		if key == authorLogin || seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, cand)
	}
	return out
}

// ListRepoMentionables lists mentionable users on a repository for `@` autocomplete and author filters.
func (s *Service) ListRepoMentionables(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, queryStr string, limit int) (github.UserPage, error) {
	if limit <= 0 || limit > 50 {
		limit = 30
	}
	const query = `
query($owner: String!, $repo: String!, $first: Int!, $query: String) {
  repository(owner: $owner, name: $repo) {
    mentionableUsers(first: $first, query: $query) {
      pageInfo { endCursor hasNextPage }
      nodes { login name avatarUrl url __typename }
    }
  }
}`
	vars := map[string]any{"owner": ref.Owner, "repo": ref.Repo, "first": limit}
	if q := strings.TrimSpace(queryStr); q != "" {
		vars["query"] = q
	}
	var data struct {
		Repository *struct {
			MentionableUsers struct {
				PageInfo struct {
					EndCursor   string `json:"endCursor"`
					HasNextPage bool   `json:"hasNextPage"`
				} `json:"pageInfo"`
				Nodes []gqlUser `json:"nodes"`
			} `json:"mentionableUsers"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.UserPage{}, err
	}
	if data.Repository == nil {
		return github.UserPage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "repository not found"}
	}
	conn := data.Repository.MentionableUsers
	users := make([]github.User, 0, len(conn.Nodes))
	for i := range conn.Nodes {
		users = append(users, mapGQLUser(&conn.Nodes[i]))
	}
	return github.UserPage{
		Users: users,
		PageInfo: github.PageInfo{
			EndCursor:   conn.PageInfo.EndCursor,
			HasNextPage: conn.PageInfo.HasNextPage,
		},
	}, nil
}

type gqlReferenceNode struct {
	Typename         string `json:"__typename"`
	Number           int    `json:"number"`
	Title            string `json:"title"`
	IssueState       string `json:"issueState"`
	PullRequestState string `json:"pullRequestState"`
}

// SearchRepoReferences searches issues and pull requests in a repository for `#` autocomplete.
func (s *Service) SearchRepoReferences(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, queryStr string, limit int) (github.ReferenceCandidatePage, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	const query = `
query($owner: String!, $repo: String!, $q: String!, $first: Int!, $number: Int!, $exact: Boolean!) {
  search(query: $q, type: ISSUE, first: $first) {
    pageInfo { endCursor hasNextPage }
    nodes {
      __typename
      ... on Issue { number title issueState: state }
      ... on PullRequest { number title pullRequestState: state }
    }
  }
  repository(owner: $owner, name: $repo) @include(if: $exact) {
    issueOrPullRequest(number: $number) {
      __typename
      ... on Issue { number title issueState: state }
      ... on PullRequest { number title pullRequestState: state }
    }
  }
}`
	trimmed := strings.TrimPrefix(strings.TrimSpace(queryStr), "#")
	exactNum, parseErr := strconv.Atoi(trimmed)
	isExact := parseErr == nil && exactNum > 0
	searchQ := fmt.Sprintf("repo:%s/%s", ref.Owner, ref.Repo)
	if cleaned := sanitizeSearchFreeText(trimmed); cleaned != "" {
		searchQ += " " + cleaned
	}
	vars := map[string]any{
		"owner":  ref.Owner,
		"repo":   ref.Repo,
		"q":      searchQ,
		"first":  limit,
		"number": max(exactNum, 1),
		"exact":  isExact,
	}
	var data struct {
		Search struct {
			PageInfo struct {
				EndCursor   string `json:"endCursor"`
				HasNextPage bool   `json:"hasNextPage"`
			} `json:"pageInfo"`
			Nodes []gqlReferenceNode `json:"nodes"`
		} `json:"search"`
		Repository *struct {
			Exact *gqlReferenceNode `json:"issueOrPullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.ReferenceCandidatePage{}, err
	}
	seen := make(map[int]bool)
	out := make([]github.ReferenceCandidate, 0, len(data.Search.Nodes)+1)
	if data.Repository != nil && data.Repository.Exact != nil {
		if cand, ok := mapGQLReferenceNode(data.Repository.Exact); ok {
			seen[cand.Number] = true
			out = append(out, cand)
		}
	}
	for i := range data.Search.Nodes {
		if cand, ok := mapGQLReferenceNode(&data.Search.Nodes[i]); ok && !seen[cand.Number] {
			seen[cand.Number] = true
			out = append(out, cand)
		}
	}
	return github.ReferenceCandidatePage{
		Candidates: out,
		PageInfo: github.PageInfo{
			EndCursor:   data.Search.PageInfo.EndCursor,
			HasNextPage: data.Search.PageInfo.HasNextPage,
		},
	}, nil
}

func mapGQLReferenceNode(src *gqlReferenceNode) (github.ReferenceCandidate, bool) {
	if src == nil || src.Number <= 0 {
		return github.ReferenceCandidate{}, false
	}
	switch src.Typename {
	case "Issue":
		return github.ReferenceCandidate{
			Kind:   "issue",
			Number: src.Number,
			Title:  src.Title,
			Status: strings.ToLower(src.IssueState),
		}, true
	case "PullRequest":
		return github.ReferenceCandidate{
			Kind:   "pull_request",
			Number: src.Number,
			Title:  src.Title,
			Status: strings.ToLower(src.PullRequestState),
		}, true
	default:
		return github.ReferenceCandidate{}, false
	}
}
