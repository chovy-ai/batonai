package githubimpl

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type extendedMockState struct {
	now                string
	lastSearchQ        string
	viewedMutationSeen atomic.Bool
	deleteCommentSeen  atomic.Bool
	ghesChecksAttempts atomic.Int32
}

func (st *extendedMockState) serveHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/graphql" {
		st.serveGraphQL(w, r)
		return
	}
	switch r.URL.Path {
	case "/repos/org/app/contents/src/main.go":
		writeHTTP(w, "package main\nfunc main() {}\n")
	case "/repos/org/app/contents/bin/img.png":
		if _, err := w.Write([]byte{0x89, 'P', 'N', 'G', 0x00, 0x01}); err != nil {
			return
		}
	default:
		w.WriteHeader(http.StatusNotFound)
	}
}

func (st *extendedMockState) serveGraphQL(w http.ResponseWriter, r *http.Request) {
	var req graphqlRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	if st.serveSearchOrReviewGraphQL(w, &req) {
		return
	}
	st.serveRepoOrChecksGraphQL(w, &req)
}

func (st *extendedMockState) serveSearchOrReviewGraphQL(w http.ResponseWriter, req *graphqlRequest) bool {
	switch {
	case strings.Contains(req.Query, "search(query: $q, type: ISSUE"):
		if q, ok := req.Variables["q"].(string); ok {
			st.lastSearchQ = q
		}
		if strings.Contains(req.Query, "issueOrPullRequest") {
			writeHTTP(w, `{"data":{"search":{"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"__typename":"Issue","number":7,"title":"Fix bug","issueState":"OPEN"}]},"repository":{"issueOrPullRequest":{"__typename":"PullRequest","number":42,"title":"Target PR","pullRequestState":"OPEN"}}}}`)
			return true
		}
		writeHTTPf(w, `{"data":{"search":{"issueCount":1,"pageInfo":{"endCursor":"C1","hasNextPage":false},"nodes":[{"id":"PR_42","number":42,"url":"https://github.com/org/app/pull/42","title":"Aligned PR","state":"OPEN","isDraft":false,"baseRefName":"main","headRefName":"feat","headRefOid":"sha1","additions":12,"deletions":3,"changedFiles":2,"mergeable":"MERGEABLE","mergeStateStatus":"CLEAN","reviewDecision":"APPROVED","createdAt":"%s","updatedAt":"%s","repository":{"nameWithOwner":"org/app"},"author":{"login":"alice","name":"Alice","__typename":"User"},"commits":{"nodes":[{"commit":{"statusCheckRollup":{"state":"SUCCESS"}}}]}}]}}}`, st.now, st.now)
		return true
	case strings.Contains(req.Query, "viewerViewedState"):
		writeHTTP(w, `{"data":{"repository":{"pullRequest":{"files":{"totalCount":2,"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"path":"a.go","viewerViewedState":"VIEWED"},{"path":"b.go","viewerViewedState":"DISMISSED"}]}}}}}`)
		return true
	case strings.Contains(req.Query, "pullRequest(number: $number) { id }"):
		writeHTTP(w, `{"data":{"repository":{"pullRequest":{"id":"PR_42"}}}}`)
		return true
	case strings.Contains(req.Query, "markFileAsViewed"):
		st.viewedMutationSeen.Store(true)
		writeHTTP(w, `{"data":{"f0":{"clientMutationId":"1"},"f1":{"clientMutationId":"2"}}}`)
		return true
	case strings.Contains(req.Query, "updatePullRequestReviewComment"):
		writeHTTPf(w, `{"data":{"updatePullRequestReviewComment":{"pullRequestReviewComment":{"id":"PRRC_1","databaseId":101,"body":"edited","url":"https://github.com/org/app/pull/42#r101","createdAt":"%s","updatedAt":"%s","author":{"login":"alice","__typename":"User"}}}}}`, st.now, st.now)
		return true
	case strings.Contains(req.Query, "deletePullRequestReviewComment"):
		st.deleteCommentSeen.Store(true)
		writeHTTP(w, `{"data":{"deletePullRequestReviewComment":{"clientMutationId":"1"}}}`)
		return true
	default:
		return false
	}
}

func (st *extendedMockState) serveRepoOrChecksGraphQL(w http.ResponseWriter, req *graphqlRequest) {
	switch {
	case strings.Contains(req.Query, "timelineItems("):
		writeHTTPf(w, `{"data":{"repository":{"pullRequest":{"timelineItems":{"totalCount":2,"pageInfo":{"endCursor":"T1","hasNextPage":false},"nodes":[{"__typename":"LabeledEvent","id":"LE_1","createdAt":"%s","actor":{"login":"alice","__typename":"User"},"label":{"name":"bug","color":"ff0000"}},{"__typename":"HeadRefForcePushedEvent","id":"FP_1","createdAt":"%s","actor":{"login":"alice","__typename":"User"},"beforeCommit":{"oid":"old1"},"afterCommit":{"oid":"new2"}}]}}}}}`, st.now, st.now)
	case strings.Contains(req.Query, "addReaction("):
		writeHTTP(w, `{"data":{"addReaction":{"subject":{"reactionGroups":[{"content":"THUMBS_UP","viewerHasReacted":true,"reactors":{"totalCount":2,"nodes":[{"login":"alice"},{"login":"bob"}]}}]}}}}`)
	case strings.Contains(req.Query, "refs(refPrefix:"):
		writeHTTP(w, `{"data":{"repository":{"defaultBranchRef":{"name":"main"},"refs":{"totalCount":2,"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"name":"main","target":{"oid":"aaa"},"branchProtectionRule":{"id":"BPR_1"}},{"name":"feat","target":{"oid":"bbb"}}]}}}}`)
	case strings.Contains(req.Query, "assignableUsers("):
		writeHTTP(w, `{"data":{"repository":{"assignableUsers":{"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"__typename":"User","login":"alice","name":"Alice"},{"__typename":"User","login":"bob","name":"Bob"}]},"pullRequest":{"author":{"login":"alice"},"reviewRequests":{"nodes":[{"requestedReviewer":{"__typename":"Team","combinedSlug":"org/core","teamName":"Core"}}]}}}}} `)
	case strings.Contains(req.Query, "mentionableUsers("):
		writeHTTP(w, `{"data":{"repository":{"mentionableUsers":{"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"__typename":"User","login":"carol","name":"Carol"}]}}}}`)
	case strings.Contains(req.Query, "statusCheckRollup") && strings.Contains(req.Query, "contexts(first: 100"):
		if st.ghesChecksAttempts.Add(1) == 1 {
			writeHTTP(w, `{"errors":[{"type":"VALIDATION","message":"Field 'isRequired' doesn't exist on type 'CheckRun'"}]}`)
			return
		}
		writeHTTP(w, `{"data":{"repository":{"pullRequest":{"headRefOid":"sha1","commits":{"nodes":[{"commit":{"statusCheckRollup":{"contexts":{"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"__typename":"CheckRun","id":"CR_2","databaseId":601,"name":"build","status":"COMPLETED","conclusion":"SUCCESS","checkSuite":{"databaseId":99,"workflowRun":{"databaseId":888,"workflow":{"name":"Build"}}}}]}}}}]}}}}}`)
	default:
		writeHTTP(w, `{"data":{}}`)
	}
}

func TestSearchPRsFileContentAndReviewExtras(t *testing.T) {
	t.Parallel()
	st := &extendedMockState{now: time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC).Format(time.RFC3339)}
	srv := httptest.NewServer(http.HandlerFunc(st.serveHTTP))
	defer srv.Close()

	ghBin := writeFakeGH(t, `echo "gho_test_token"`)
	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{
		ghBin:       ghBin,
		restBaseURL: srv.URL,
		graphqlURL:  srv.URL + "/graphql",
	})
	ref := github.RepoRef{Host: "github.com", Owner: "org", Repo: "app"}
	acct := github.AccountSelector{}

	verifySearchAndFileContent(t, svc, ref, acct, st)
	verifyReviewExtrasAndTimeline(t, svc, ref, acct, st)
	verifyRepoQueriesAndGHESChecks(t, svc, ref, acct, st)
}

func verifySearchAndFileContent(t *testing.T, svc *Service, ref github.RepoRef, acct github.AccountSelector, st *extendedMockState) {
	t.Helper()
	ctx := t.Context()

	searchPage, err := svc.SearchPullRequests(ctx, acct, &github.SearchPRInput{
		Host:         "github.com",
		Repos:        []github.RepoRef{ref},
		Status:       "open",
		Involvement:  "involved",
		Labels:       []string{"needs review"},
		Draft:        "ready",
		IncludeStats: true,
	})
	if err != nil || len(searchPage.PullRequests) != 1 || searchPage.PullRequests[0].Additions != 12 {
		t.Fatalf("SearchPullRequests: (%+v, %v)", searchPage, err)
	}
	if !strings.Contains(st.lastSearchQ, "repo:org/app") || !strings.Contains(st.lastSearchQ, "involves:@me") || !strings.Contains(st.lastSearchQ, `label:"needs review"`) {
		t.Fatalf("unexpected search query: %q", st.lastSearchQ)
	}

	fileContent, err := svc.GetRepoFileContent(ctx, ref, acct, "sha1", "src/main.go", 1024)
	if err != nil || fileContent.IsBinary || !strings.Contains(fileContent.Content, "package main") {
		t.Fatalf("GetRepoFileContent text: (%+v, %v)", fileContent, err)
	}
	binContent, err := svc.GetRepoFileContent(ctx, ref, acct, "sha1", "bin/img.png", 1024)
	if err != nil || !binContent.IsBinary || binContent.Content != "" {
		t.Fatalf("GetRepoFileContent binary: (%+v, %v)", binContent, err)
	}
}

func verifyReviewExtrasAndTimeline(t *testing.T, svc *Service, ref github.RepoRef, acct github.AccountSelector, st *extendedMockState) {
	t.Helper()
	ctx := t.Context()

	viewed, err := svc.ListPRViewedFiles(ctx, ref, acct, 42, "", 50)
	if err != nil || len(viewed.Files) != 2 || viewed.Files[0].ViewedState != github.FileViewedStateViewed || viewed.Files[1].ViewedState != github.FileViewedStateDismissed {
		t.Fatalf("ListPRViewedFiles: (%+v, %v)", viewed, err)
	}
	updatedViewed, err := svc.SetPRFilesViewed(ctx, ref, acct, 42, []github.PRFileViewedUpdate{
		{Path: "a.go", Viewed: true},
		{Path: "b.go", Viewed: false},
	})
	if err != nil || !st.viewedMutationSeen.Load() || len(updatedViewed) != 2 || updatedViewed[1].ViewedState != github.FileViewedStateUnviewed {
		t.Fatalf("SetPRFilesViewed: (%+v, %v)", updatedViewed, err)
	}

	edited, err := svc.UpdatePRReviewComment(ctx, ref, acct, "PRRC_1", "edited")
	if err != nil || edited.Body != "edited" {
		t.Fatalf("UpdatePRReviewComment: (%+v, %v)", edited, err)
	}
	if err := svc.DeletePRReviewComment(ctx, ref, acct, "PRRC_1"); err != nil || !st.deleteCommentSeen.Load() {
		t.Fatalf("DeletePRReviewComment: %v", err)
	}

	timeline, err := svc.ListPRTimeline(ctx, ref, acct, 42, "", 50)
	if err != nil || len(timeline.Items) != 2 || timeline.Items[0].Kind != "labeled" || timeline.Items[1].AfterSHA != "new2" {
		t.Fatalf("ListPRTimeline: (%+v, %v)", timeline, err)
	}
	rx, err := svc.AddReaction(ctx, ref, acct, "PR_42", github.ReactionThumbsUp)
	if err != nil || rx.TotalCount != 2 || !rx.ViewerHasReacted {
		t.Fatalf("AddReaction: (%+v, %v)", rx, err)
	}
}

func verifyRepoQueriesAndGHESChecks(t *testing.T, svc *Service, ref github.RepoRef, acct github.AccountSelector, st *extendedMockState) {
	t.Helper()
	ctx := t.Context()

	branches, err := svc.ListRepoBranches(ctx, ref, acct, "", "", 20)
	if err != nil || len(branches.Branches) != 2 || !branches.Branches[0].IsDefault || !branches.Branches[0].IsProtected {
		t.Fatalf("ListRepoBranches: (%+v, %v)", branches, err)
	}
	reviewers, err := svc.ListRepoReviewers(ctx, ref, acct, 42, "", 20)
	if err != nil || len(reviewers.Candidates) != 2 || reviewers.Candidates[0].Kind != "team" || !reviewers.Candidates[0].AlreadyRequested || reviewers.Candidates[1].Login != "bob" {
		t.Fatalf("ListRepoReviewers: (%+v, %v)", reviewers, err)
	}
	mentionables, err := svc.ListRepoMentionables(ctx, ref, acct, "", 20)
	if err != nil || len(mentionables.Users) != 1 || mentionables.Users[0].Login != "carol" {
		t.Fatalf("ListRepoMentionables: (%+v, %v)", mentionables, err)
	}
	refs, err := svc.SearchRepoReferences(ctx, ref, acct, "#42", 20)
	if err != nil || len(refs.Candidates) != 2 || refs.Candidates[0].Number != 42 || refs.Candidates[0].Kind != "pull_request" {
		t.Fatalf("SearchRepoReferences: (%+v, %v)", refs, err)
	}

	checks, err := svc.ListPRChecks(ctx, ref, acct, 42, "")
	if err != nil || len(checks.Checks) != 1 || checks.Checks[0].WorkflowRunID != 888 || st.ghesChecksAttempts.Load() != 2 {
		t.Fatalf("GHES ListPRChecks fallback: (%+v, %v, attempts=%d)", checks, err, st.ghesChecksAttempts.Load())
	}
}

func TestDeletePRBranchSafetyGuardsAndRevert(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	now := time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC).Format(time.RFC3339)

	prState := "MERGED"
	tipOID := "expected_sha"
	headBranch := "feat/x"
	var updateRefsCalled atomic.Bool

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req graphqlRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		switch {
		case strings.Contains(req.Query, "headRepository { id }"):
			writeHTTPf(w, `{"data":{"repository":{"pullRequest":{"state":"%s","headRefName":"%s","headRepository":{"id":"R_HEAD"}}}}}`, prState, headBranch)
		case strings.Contains(req.Query, "defaultBranchRef { name }"):
			writeHTTPf(w, `{"data":{"node":{"defaultBranchRef":{"name":"main"},"ref":{"target":{"oid":"%s"}}}}}`, tipOID)
		case strings.Contains(req.Query, "updateRefs("):
			updateRefsCalled.Store(true)
			writeHTTP(w, `{"data":{"updateRefs":{"clientMutationId":"1"}}}`)
		case strings.Contains(req.Query, "pullRequest(number: $number) { id }"):
			writeHTTP(w, `{"data":{"repository":{"pullRequest":{"id":"PR_42"}}}}`)
		case strings.Contains(req.Query, "revertPullRequest("):
			writeHTTP(w, `{"data":{"revertPullRequest":{"revertPullRequest":{"number":43}}}}`)
		case strings.Contains(req.Query, "mergeStateStatus"):
			writeHTTPf(w, `{"data":{"repository":{"pullRequest":{"id":"PR_43","number":43,"url":"https://github.com/org/app/pull/43","title":"Revert #42","state":"OPEN","baseRefName":"main","headRefName":"revert-42","headRefOid":"revsha","createdAt":"%s","updatedAt":"%s"}}}}`, now, now)
		default:
			writeHTTP(w, `{"data":{}}`)
		}
	}))
	defer srv.Close()

	ghBin := writeFakeGH(t, `echo "gho_test_token"`)
	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{
		ghBin:       ghBin,
		restBaseURL: srv.URL,
		graphqlURL:  srv.URL + "/graphql",
	})
	ref := github.RepoRef{Host: "github.com", Owner: "org", Repo: "app"}
	acct := github.AccountSelector{}

	prState = "OPEN"
	var apiErr *github.APIError
	if _, err := svc.DeletePRBranch(ctx, ref, acct, 42, "expected_sha"); !errors.As(err, &apiErr) || apiErr.Kind != "branch_not_deletable" {
		t.Fatalf("expected branch_not_deletable for open PR, got %v", err)
	}

	prState = "MERGED"
	headBranch = "main"
	if _, err := svc.DeletePRBranch(ctx, ref, acct, 42, "expected_sha"); !errors.As(err, &apiErr) || apiErr.Kind != "branch_not_deletable" {
		t.Fatalf("expected branch_not_deletable for default branch, got %v", err)
	}

	headBranch = "feat/x"
	tipOID = "moved_sha"
	if _, err := svc.DeletePRBranch(ctx, ref, acct, 42, "expected_sha"); !errors.As(err, &apiErr) || apiErr.Kind != "branch_head_moved" {
		t.Fatalf("expected branch_head_moved, got %v", err)
	}

	tipOID = "expected_sha"
	res, err := svc.DeletePRBranch(ctx, ref, acct, 42, "expected_sha")
	if err != nil || !res.Deleted || res.Branch != "feat/x" || !updateRefsCalled.Load() {
		t.Fatalf("DeletePRBranch success: (%+v, %v)", res, err)
	}

	reverted, err := svc.RevertPullRequest(ctx, ref, acct, 42)
	if err != nil || reverted.Number != 43 {
		t.Fatalf("RevertPullRequest: (%+v, %v)", reverted, err)
	}
}
