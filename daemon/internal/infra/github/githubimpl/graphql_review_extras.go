package githubimpl

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
)

const zeroGitOID = "0000000000000000000000000000000000000000"

// ListPRViewedFiles lists the viewer's viewed state for files in a pull request.
func (s *Service) ListPRViewedFiles(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, cursor string, limit int) (github.PRViewedFilesPage, error) {
	if limit <= 0 || limit > maxPerPage {
		limit = maxPerPage
	}
	const query = `
query($owner: String!, $repo: String!, $number: Int!, $first: Int!, $after: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      files(first: $first, after: $after) {
        totalCount
        pageInfo { endCursor hasNextPage }
        nodes { path viewerViewedState }
      }
    }
  }
}`
	vars := map[string]any{"owner": ref.Owner, "repo": ref.Repo, "number": number, "first": limit}
	if cursor != "" {
		vars["after"] = cursor
	}
	var data struct {
		Repository *struct {
			PullRequest *struct {
				Files struct {
					TotalCount int `json:"totalCount"`
					PageInfo   struct {
						EndCursor   string `json:"endCursor"`
						HasNextPage bool   `json:"hasNextPage"`
					} `json:"pageInfo"`
					Nodes []struct {
						Path              string `json:"path"`
						ViewerViewedState string `json:"viewerViewedState"`
					} `json:"nodes"`
				} `json:"files"`
			} `json:"pullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.PRViewedFilesPage{}, err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil {
		return github.PRViewedFilesPage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	conn := data.Repository.PullRequest.Files
	files := make([]github.PRFileViewedState, 0, len(conn.Nodes))
	for _, n := range conn.Nodes {
		files = append(files, github.PRFileViewedState{
			Path:        n.Path,
			ViewedState: normalizeViewedState(n.ViewerViewedState),
		})
	}
	return github.PRViewedFilesPage{
		Files: files,
		PageInfo: github.PageInfo{
			EndCursor:   conn.PageInfo.EndCursor,
			HasNextPage: conn.PageInfo.HasNextPage,
			TotalCount:  conn.TotalCount,
		},
	}, nil
}

// SetPRFilesViewed marks or unmarks up to 50 PR files as viewed in a single aliased GraphQL mutation.
func (s *Service) SetPRFilesViewed(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, updates []github.PRFileViewedUpdate) ([]github.PRFileViewedState, error) {
	if len(updates) == 0 {
		return nil, nil
	}
	prID, err := s.fetchPRNodeID(ctx, ref, acct, number)
	if err != nil {
		return nil, err
	}
	var decls, body strings.Builder
	decls.WriteString("$prId: ID!")
	vars := map[string]any{"prId": prID}
	out := make([]github.PRFileViewedState, 0, len(updates))
	for i, u := range updates {
		varName := fmt.Sprintf("p%d", i)
		fmt.Fprintf(&decls, ", $%s: String!", varName)
		vars[varName] = u.Path
		op := "unmarkFileAsViewed"
		state := github.FileViewedStateUnviewed
		if u.Viewed {
			op = "markFileAsViewed"
			state = github.FileViewedStateViewed
		}
		fmt.Fprintf(&body, " f%d: %s(input: {pullRequestId: $prId, path: $%s}) { clientMutationId }", i, op, varName)
		out = append(out, github.PRFileViewedState{Path: u.Path, ViewedState: state})
	}
	mutation := fmt.Sprintf("mutation(%s) {%s }", decls.String(), body.String())
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, vars, nil); err != nil {
		return nil, err
	}
	return out, nil
}

// UpdatePRReviewComment edits the body of an inline pull request review comment.
func (s *Service) UpdatePRReviewComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, commentNativeRef, body string) (github.PRThreadComment, error) {
	const mutation = `
mutation($id: ID!, $body: String!) {
  updatePullRequestReviewComment(input: {pullRequestReviewCommentId: $id, body: $body}) {
    pullRequestReviewComment {
      id databaseId body url diffHunk isMinimized createdAt updatedAt
      commit { oid }
      author { login avatarUrl url __typename ... on User { name } }
    }
  }
}`
	var data struct {
		Updated *struct {
			Comment *gqlThreadComment `json:"pullRequestReviewComment"`
		} `json:"updatePullRequestReviewComment"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"id": commentNativeRef, "body": body}, &data); err != nil {
		return github.PRThreadComment{}, err
	}
	if data.Updated == nil || data.Updated.Comment == nil {
		return github.PRThreadComment{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "review comment not found"}
	}
	return mapGQLThreadComment(data.Updated.Comment), nil
}

// DeletePRReviewComment deletes an inline pull request review comment by GraphQL Node ID.
func (s *Service) DeletePRReviewComment(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, commentNativeRef string) error {
	const mutation = `
mutation($id: ID!) {
  deletePullRequestReviewComment(input: {id: $id}) { clientMutationId }
}`
	return s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"id": commentNativeRef}, nil)
}

type gqlTimelineNode struct {
	Typename  string    `json:"__typename"`
	ID        string    `json:"id"`
	CreatedAt time.Time `json:"createdAt"`
	Actor     *gqlUser  `json:"actor"`
	Label     *struct {
		Name        string `json:"name"`
		Color       string `json:"color"`
		Description string `json:"description"`
	} `json:"label"`
	PreviousTitle string `json:"previousTitle"`
	CurrentTitle  string `json:"currentTitle"`
	BeforeCommit  *struct {
		Oid string `json:"oid"`
	} `json:"beforeCommit"`
	AfterCommit *struct {
		Oid string `json:"oid"`
	} `json:"afterCommit"`
	PreviousRefName   string   `json:"previousRefName"`
	CurrentRefName    string   `json:"currentRefName"`
	RequestedReviewer *gqlUser `json:"requestedReviewer"`
	DismissalMessage  string   `json:"dismissalMessage"`
	Review            *struct {
		ID string `json:"id"`
	} `json:"review"`
}

// ListPRTimeline fetches structured pull request timeline events beyond basic comments/reviews/commits.
func (s *Service) ListPRTimeline(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, cursor string, limit int) (github.PRTimelinePage, error) {
	if limit <= 0 || limit > maxPerPage {
		limit = maxPerPage
	}
	const query = `
query($owner: String!, $repo: String!, $number: Int!, $first: Int!, $after: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      timelineItems(
        first: $first
        after: $after
        itemTypes: [
          LABELED_EVENT, UNLABELED_EVENT, RENAMED_TITLE_EVENT,
          READY_FOR_REVIEW_EVENT, CONVERT_TO_DRAFT_EVENT,
          HEAD_REF_FORCE_PUSHED_EVENT, BASE_REF_CHANGED_EVENT,
          REVIEW_REQUESTED_EVENT, REVIEW_REQUEST_REMOVED_EVENT,
          REVIEW_DISMISSED_EVENT, MERGED_EVENT, CLOSED_EVENT, REOPENED_EVENT
        ]
      ) {
        totalCount
        pageInfo { endCursor hasNextPage }
        nodes {
          __typename
          ... on LabeledEvent { id createdAt actor { login avatarUrl url __typename } label { name color description } }
          ... on UnlabeledEvent { id createdAt actor { login avatarUrl url __typename } label { name color description } }
          ... on RenamedTitleEvent { id createdAt actor { login avatarUrl url __typename } previousTitle currentTitle }
          ... on ReadyForReviewEvent { id createdAt actor { login avatarUrl url __typename } }
          ... on ConvertToDraftEvent { id createdAt actor { login avatarUrl url __typename } }
          ... on HeadRefForcePushedEvent { id createdAt actor { login avatarUrl url __typename } beforeCommit { oid } afterCommit { oid } }
          ... on BaseRefChangedEvent { id createdAt actor { login avatarUrl url __typename } previousRefName currentRefName }
          ... on ReviewRequestedEvent { id createdAt actor { login avatarUrl url __typename } requestedReviewer { ... on User { login avatarUrl url } ... on Bot { login avatarUrl url } } }
          ... on ReviewRequestRemovedEvent { id createdAt actor { login avatarUrl url __typename } requestedReviewer { ... on User { login avatarUrl url } ... on Bot { login avatarUrl url } } }
          ... on ReviewDismissedEvent { id createdAt actor { login avatarUrl url __typename } dismissalMessage review { id } }
          ... on MergedEvent { id createdAt actor { login avatarUrl url __typename } }
          ... on ClosedEvent { id createdAt actor { login avatarUrl url __typename } }
          ... on ReopenedEvent { id createdAt actor { login avatarUrl url __typename } }
        }
      }
    }
  }
}`
	vars := map[string]any{"owner": ref.Owner, "repo": ref.Repo, "number": number, "first": limit}
	if cursor != "" {
		vars["after"] = cursor
	}
	var data struct {
		Repository *struct {
			PullRequest *struct {
				TimelineItems struct {
					TotalCount int `json:"totalCount"`
					PageInfo   struct {
						EndCursor   string `json:"endCursor"`
						HasNextPage bool   `json:"hasNextPage"`
					} `json:"pageInfo"`
					Nodes []gqlTimelineNode `json:"nodes"`
				} `json:"timelineItems"`
			} `json:"pullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, vars, &data); err != nil {
		return github.PRTimelinePage{}, err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil {
		return github.PRTimelinePage{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	conn := data.Repository.PullRequest.TimelineItems
	items := make([]github.PRTimelineItem, 0, len(conn.Nodes))
	for i := range conn.Nodes {
		if item, ok := mapGQLTimelineNode(&conn.Nodes[i]); ok {
			items = append(items, item)
		}
	}
	return github.PRTimelinePage{
		Items: items,
		PageInfo: github.PageInfo{
			EndCursor:   conn.PageInfo.EndCursor,
			HasNextPage: conn.PageInfo.HasNextPage,
			TotalCount:  conn.TotalCount,
		},
	}, nil
}

func mapGQLTimelineNode(src *gqlTimelineNode) (github.PRTimelineItem, bool) {
	kind := timelineKindForTypename(src.Typename)
	if kind == "" {
		return github.PRTimelineItem{}, false
	}
	item := github.PRTimelineItem{
		NativeRef:        src.ID,
		Kind:             kind,
		CreatedAt:        src.CreatedAt,
		PreviousTitle:    src.PreviousTitle,
		CurrentTitle:     src.CurrentTitle,
		PreviousBase:     src.PreviousRefName,
		CurrentBase:      src.CurrentRefName,
		DismissalMessage: src.DismissalMessage,
	}
	if src.Actor != nil {
		item.Actor = mapGQLUser(src.Actor)
	}
	if src.Label != nil {
		item.Label = &github.Label{Name: src.Label.Name, Color: src.Label.Color, Description: src.Label.Description}
	}
	if src.BeforeCommit != nil {
		item.BeforeSHA = src.BeforeCommit.Oid
	}
	if src.AfterCommit != nil {
		item.AfterSHA = src.AfterCommit.Oid
	}
	if src.RequestedReviewer != nil && src.RequestedReviewer.Login != "" {
		u := mapGQLUser(src.RequestedReviewer)
		item.TargetUser = &u
	}
	if src.Review != nil {
		item.ReviewNativeRef = src.Review.ID
	}
	return item, true
}

func timelineKindForTypename(typename string) string {
	switch typename {
	case "LabeledEvent":
		return "labeled"
	case "UnlabeledEvent":
		return "unlabeled"
	case "RenamedTitleEvent":
		return "renamed"
	case "ReadyForReviewEvent":
		return "ready_for_review"
	case "ConvertToDraftEvent":
		return "convert_to_draft"
	case "HeadRefForcePushedEvent":
		return "head_ref_force_pushed"
	case "BaseRefChangedEvent":
		return "base_ref_changed"
	case "ReviewRequestedEvent":
		return "review_requested"
	case "ReviewRequestRemovedEvent":
		return "review_request_removed"
	case "ReviewDismissedEvent":
		return "review_dismissed"
	case "MergedEvent":
		return "merged"
	case "ClosedEvent":
		return "closed"
	case "ReopenedEvent":
		return "reopened"
	default:
		return ""
	}
}

// AddReaction adds an emoji reaction to a reactable GitHub GraphQL node.
func (s *Service) AddReaction(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, subjectNativeRef string, content github.ReactionContent) (github.ReactionGroup, error) {
	return s.mutateReaction(ctx, ref.Host, acct, "addReaction", subjectNativeRef, content)
}

// RemoveReaction removes an emoji reaction from a reactable GitHub GraphQL node.
func (s *Service) RemoveReaction(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, subjectNativeRef string, content github.ReactionContent) (github.ReactionGroup, error) {
	return s.mutateReaction(ctx, ref.Host, acct, "removeReaction", subjectNativeRef, content)
}

func (s *Service) mutateReaction(ctx context.Context, host string, acct github.AccountSelector, op, subjectID string, content github.ReactionContent) (github.ReactionGroup, error) {
	mutation := fmt.Sprintf(`
mutation($subjectId: ID!, $content: ReactionContent!) {
  %s(input: {subjectId: $subjectId, content: $content}) {
    subject {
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
}`, op)
	var raw map[string]struct {
		Subject *struct {
			ReactionGroups []gqlReactionGroup `json:"reactionGroups"`
		} `json:"subject"`
	}
	vars := map[string]any{"subjectId": subjectID, "content": strings.ToUpper(string(content))}
	if err := s.doGraphQL(ctx, host, acct, mutation, vars, &raw); err != nil {
		return github.ReactionGroup{}, err
	}
	entry := raw[op]
	if entry.Subject != nil {
		for _, g := range mapGQLReactionGroups(entry.Subject.ReactionGroups) {
			if g.Content == content {
				return g, nil
			}
		}
	}
	return github.ReactionGroup{Content: content, TotalCount: 0, ViewerHasReacted: false}, nil
}

// DeletePRBranch safely deletes a closed/merged PR's head branch using a CAS check against expectedHeadSHA.
func (s *Service) DeletePRBranch(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int, expectedHeadSHA string) (github.DeleteBranchResult, error) {
	info, err := s.fetchPRBranchToDelete(ctx, ref, acct, number)
	if err != nil {
		return github.DeleteBranchResult{}, err
	}
	if strings.EqualFold(info.state, "OPEN") {
		return github.DeleteBranchResult{}, &github.APIError{StatusCode: http.StatusConflict, Kind: "branch_not_deletable", Message: "cannot delete branch while pull request is open"}
	}
	if info.headRepoID == "" || info.headRefName == "" {
		return github.DeleteBranchResult{}, &github.APIError{StatusCode: http.StatusConflict, Kind: "branch_not_deletable", Message: "pull request head branch repository is unavailable"}
	}
	qualifiedRef := "refs/heads/" + info.headRefName
	defaultBranch, currentOID, err := s.fetchSourceBranchTip(ctx, ref.Host, acct, info.headRepoID, qualifiedRef)
	if err != nil {
		return github.DeleteBranchResult{}, err
	}
	if info.headRefName == defaultBranch {
		return github.DeleteBranchResult{}, &github.APIError{StatusCode: http.StatusConflict, Kind: "branch_not_deletable", Message: "refusing to delete repository default branch"}
	}
	if currentOID == "" {
		return github.DeleteBranchResult{Deleted: false, Branch: info.headRefName}, nil
	}
	if !strings.EqualFold(currentOID, expectedHeadSHA) {
		return github.DeleteBranchResult{}, &github.APIError{StatusCode: http.StatusConflict, Kind: "branch_head_moved", Message: "head branch tip moved past expected commit SHA"}
	}
	const mutation = `
mutation($input: UpdateRefsInput!) {
  updateRefs(input: $input) { clientMutationId }
}`
	vars := map[string]any{
		"input": map[string]any{
			"repositoryId": info.headRepoID,
			"refUpdates": []map[string]any{{
				"name":      qualifiedRef,
				"beforeOid": currentOID,
				"afterOid":  zeroGitOID,
			}},
		},
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, vars, nil); err != nil {
		return github.DeleteBranchResult{}, err
	}
	return github.DeleteBranchResult{Deleted: true, Branch: info.headRefName}, nil
}

type prBranchDeleteInfo struct {
	state       string
	headRefName string
	headRepoID  string
}

func (s *Service) fetchPRBranchToDelete(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (prBranchDeleteInfo, error) {
	const query = `
query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      state
      headRefName
      headRepository { id }
    }
  }
}`
	var data struct {
		Repository *struct {
			PullRequest *struct {
				State          string `json:"state"`
				HeadRefName    string `json:"headRefName"`
				HeadRepository *struct {
					ID string `json:"id"`
				} `json:"headRepository"`
			} `json:"pullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, map[string]any{"owner": ref.Owner, "repo": ref.Repo, "number": number}, &data); err != nil {
		return prBranchDeleteInfo{}, err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil {
		return prBranchDeleteInfo{}, &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	pr := data.Repository.PullRequest
	info := prBranchDeleteInfo{state: pr.State, headRefName: pr.HeadRefName}
	if pr.HeadRepository != nil {
		info.headRepoID = pr.HeadRepository.ID
	}
	return info, nil
}

func (s *Service) fetchSourceBranchTip(ctx context.Context, host string, acct github.AccountSelector, repoID, qualifiedRef string) (string, string, error) {
	const query = `
query($repositoryId: ID!, $ref: String!) {
  node(id: $repositoryId) {
    ... on Repository {
      defaultBranchRef { name }
      ref(qualifiedName: $ref) { target { oid } }
    }
  }
}`
	var data struct {
		Node *struct {
			DefaultBranchRef *struct {
				Name string `json:"name"`
			} `json:"defaultBranchRef"`
			Ref *struct {
				Target *struct {
					Oid string `json:"oid"`
				} `json:"target"`
			} `json:"ref"`
		} `json:"node"`
	}
	if err := s.doGraphQL(ctx, host, acct, query, map[string]any{"repositoryId": repoID, "ref": qualifiedRef}, &data); err != nil {
		return "", "", err
	}
	if data.Node == nil {
		return "", "", &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "head repository not found"}
	}
	var defaultBranch, tipOID string
	if data.Node.DefaultBranchRef != nil {
		defaultBranch = data.Node.DefaultBranchRef.Name
	}
	if data.Node.Ref != nil && data.Node.Ref.Target != nil {
		tipOID = data.Node.Ref.Target.Oid
	}
	return defaultBranch, tipOID, nil
}

// RevertPullRequest creates a revert pull request for a merged pull request via GraphQL.
func (s *Service) RevertPullRequest(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (github.PullRequest, error) {
	prID, err := s.fetchPRNodeID(ctx, ref, acct, number)
	if err != nil {
		return github.PullRequest{}, err
	}
	const mutation = `
mutation($id: ID!) {
  revertPullRequest(input: {pullRequestId: $id}) {
    revertPullRequest { number }
  }
}`
	var data struct {
		Revert *struct {
			RevertPR *struct {
				Number int `json:"number"`
			} `json:"revertPullRequest"`
		} `json:"revertPullRequest"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, mutation, map[string]any{"id": prID}, &data); err != nil {
		return github.PullRequest{}, err
	}
	if data.Revert == nil || data.Revert.RevertPR == nil || data.Revert.RevertPR.Number <= 0 {
		return github.PullRequest{}, fmt.Errorf("missing revert pull request payload: %w", github.ErrUpstreamError)
	}
	return s.GetPullRequest(ctx, ref, acct, data.Revert.RevertPR.Number)
}

func (s *Service) fetchPRNodeID(ctx context.Context, ref github.RepoRef, acct github.AccountSelector, number int) (string, error) {
	const query = `
query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) { pullRequest(number: $number) { id } }
}`
	var data struct {
		Repository *struct {
			PullRequest *struct {
				ID string `json:"id"`
			} `json:"pullRequest"`
		} `json:"repository"`
	}
	if err := s.doGraphQL(ctx, ref.Host, acct, query, map[string]any{"owner": ref.Owner, "repo": ref.Repo, "number": number}, &data); err != nil {
		return "", err
	}
	if data.Repository == nil || data.Repository.PullRequest == nil || data.Repository.PullRequest.ID == "" {
		return "", &github.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "pull request not found"}
	}
	return data.Repository.PullRequest.ID, nil
}

func normalizeViewedState(raw string) github.FileViewedState {
	switch strings.ToUpper(strings.TrimSpace(raw)) {
	case "VIEWED":
		return github.FileViewedStateViewed
	case "DISMISSED":
		return github.FileViewedStateDismissed
	default:
		return github.FileViewedStateUnviewed
	}
}
