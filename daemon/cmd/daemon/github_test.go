package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"connectrpc.com/connect"
	"go.uber.org/mock/gomock"

	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/github/githubtest"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree/worktreeimpl"
	modgithub "github.com/chovy-ai/batonai/daemon/internal/modules/github"
	ghcontract "github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

type githubTestHarness struct {
	paths        home.Paths
	streamClient stream.Client
	authClient   daemonv1connect.GitHubAuthServiceClient
	repoClient   daemonv1connect.GitHubRepoServiceClient
	prClient     daemonv1connect.GitHubPullRequestServiceClient
	issueClient  daemonv1connect.GitHubIssueServiceClient
}

func setupGitHubTestHarness(t *testing.T, mockGH infragh.Service) *githubTestHarness {
	t.Helper()

	logger := slog.New(slog.DiscardHandler)
	hub := streamimpl.New(clock.System{}, logger)
	t.Cleanup(hub.Close)

	paths := home.Paths{Root: t.TempDir()}
	release, err := paths.Lock()
	if err != nil {
		t.Fatalf("paths.Lock: %v", err)
	}
	t.Cleanup(func() {
		if unlockErr := release(); unlockErr != nil {
			t.Errorf("paths.Unlock: %v", unlockErr)
		}
	})

	procs := processimpl.New(paths, idgen.UUIDv7{}, trace.New(), logger)
	if err := procs.Starting(t.Context()); err != nil {
		t.Fatalf("procs.Starting: %v", err)
	}
	procCtx, cancelProc := context.WithCancel(t.Context())
	safego.Go(func() {
		if runErr := procs.Running(procCtx); runErr != nil && !errors.Is(runErr, context.Canceled) {
			logger.Error("test process supervisor failed", "error", runErr)
		}
	}, func(any) {})
	t.Cleanup(func() {
		cancelProc()
		stopCtx, cancelStop := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancelStop()
		if stopErr := procs.Stopping(stopCtx, nil); stopErr != nil {
			t.Errorf("procs.Stopping: %v", stopErr)
		}
	})

	wt := worktreeimpl.New(procs, paths)
	mod := modgithub.New(&modgithub.Deps{
		GitHub:    mockGH,
		Worktrees: wt,
		Paths:     paths,
		Stream:    hub,
		Logger:    logger,
	})

	mux := http.NewServeMux()
	for _, routeFn := range mod.ConnectRoutes {
		pattern, handler := routeFn()
		mux.Handle(pattern, handler)
	}
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	streamClient, err := hub.Connect(stream.Renderer)
	if err != nil {
		t.Fatalf("hub.Connect: %v", err)
	}
	t.Cleanup(streamClient.Close)
	streamClient.Subscribe([]string{ghcontract.TopicGitHubAuth})
	streamClient.Resume(0)
	select {
	case <-streamClient.Deliveries():
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for stream subscription ack")
	}

	return &githubTestHarness{
		paths:        paths,
		streamClient: streamClient,
		authClient:   daemonv1connect.NewGitHubAuthServiceClient(srv.Client(), srv.URL),
		repoClient:   daemonv1connect.NewGitHubRepoServiceClient(srv.Client(), srv.URL),
		prClient:     daemonv1connect.NewGitHubPullRequestServiceClient(srv.Client(), srv.URL),
		issueClient:  daemonv1connect.NewGitHubIssueServiceClient(srv.Client(), srv.URL),
	}
}

func TestGitHubModuleConnectRPCAndStream(t *testing.T) {
	t.Parallel()

	ctrl := gomock.NewController(t)
	mockGH := githubtest.NewMockService(ctrl)
	h := setupGitHubTestHarness(t, mockGH)

	verifyGitHubAuthRPCAndStream(t, h, mockGH)
	verifyGitHubRepoAndErrorsRPC(t, h, mockGH)
}

func verifyGitHubAuthRPCAndStream(t *testing.T, h *githubTestHarness, mockGH *githubtest.MockService) {
	t.Helper()

	now := time.Now().UTC().Truncate(time.Second)
	mockGH.EXPECT().
		StartLogin(gomock.Any(), infragh.StartLoginInput{Host: "github.com", Scopes: []string{"repo"}}, gomock.Any()).
		Return(infragh.LoginSession{
			ID:              "login-1",
			Host:            "github.com",
			Status:          infragh.LoginStatusAwaitingUser,
			OneTimeCode:     "ABCD-1234",
			VerificationURL: "https://github.com/login/device",
			CreatedAt:       now,
			UpdatedAt:       now,
		}, nil)

	startResp, err := h.authClient.StartGitHubLogin(t.Context(), connect.NewRequest(&daemonv1.StartGitHubLoginRequest{
		Scopes: []string{"repo"},
	}))
	if err != nil {
		t.Fatalf("StartGitHubLogin RPC error: %v", err)
	}
	if startResp.Msg.GetCode() != 0 || startResp.Msg.GetData().GetSession().GetOneTimeCode() != "ABCD-1234" {
		t.Fatalf("StartGitHubLogin unexpected response: %+v", startResp.Msg)
	}
	assertStreamEventType(t, h.streamClient, ghcontract.TopicGitHubAuth, ghcontract.PushLoginUpdated)

	mockGH.EXPECT().
		LoginWithToken(gomock.Any(), "github.com", "ghp_secret").
		Return(infragh.AuthStatus{
			Installed: true,
			GHVersion: "2.65.0",
			Accounts:  []infragh.AuthAccount{{Host: "github.com", Login: "octocat", Active: true, Status: "logged_in"}},
		}, nil)
	loginResp, err := h.authClient.LoginGitHubWithToken(t.Context(), connect.NewRequest(&daemonv1.LoginGitHubWithTokenRequest{
		Token: "ghp_secret",
	}))
	if err != nil {
		t.Fatalf("LoginGitHubWithToken RPC error: %v", err)
	}
	if loginResp.Msg.GetCode() != 0 || len(loginResp.Msg.GetData().GetAuth().GetAccounts()) != 1 {
		t.Fatalf("LoginGitHubWithToken unexpected response: %+v", loginResp.Msg)
	}
	assertStreamEventType(t, h.streamClient, ghcontract.TopicGitHubAuth, ghcontract.PushAuthUpdated)
}

func verifyGitHubRepoAndErrorsRPC(t *testing.T, h *githubTestHarness, mockGH *githubtest.MockService) {
	t.Helper()

	repoDir := initTempGitRepo(t)
	resolveResp, err := h.repoClient.ResolveLocalGitHubRepo(t.Context(), connect.NewRequest(&daemonv1.ResolveLocalGitHubRepoRequest{
		Path: repoDir,
	}))
	if err != nil {
		t.Fatalf("ResolveLocalGitHubRepo RPC error: %v", err)
	}
	if resolveResp.Msg.GetCode() != 0 {
		t.Fatalf("ResolveLocalGitHubRepo failed: code=%d msg=%s", resolveResp.Msg.GetCode(), resolveResp.Msg.GetMsg())
	}
	resolution := resolveResp.Msg.GetData().GetResolution()
	if resolution.GetPrimary().GetOwner() != "upstream-org" || resolution.GetPrimary().GetRepo() != "batonai" {
		t.Fatalf("unexpected primary repo: %+v", resolution.GetPrimary())
	}
	if len(resolution.GetCandidates()) != 2 {
		t.Fatalf("expected 2 remote candidates, got %d", len(resolution.GetCandidates()))
	}

	blockedResp, err := h.repoClient.ResolveLocalGitHubRepo(t.Context(), connect.NewRequest(&daemonv1.ResolveLocalGitHubRepoRequest{
		Path: h.paths.Root,
	}))
	if err != nil {
		t.Fatalf("ResolveLocalGitHubRepo blocked RPC error: %v", err)
	}
	if blockedResp.Msg.GetCode() != ghcontract.ErrInvalidInput.Code() {
		t.Fatalf("expected ErrInvalidInput (%d) for daemon home path, got %d", ghcontract.ErrInvalidInput.Code(), blockedResp.Msg.GetCode())
	}

	mockGH.EXPECT().
		GetRepo(gomock.Any(), infragh.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "missing"}, infragh.AccountSelector{}).
		Return(infragh.Repo{}, &infragh.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "Not Found"})
	missingRepoResp, err := h.repoClient.GetGitHubRepo(t.Context(), connect.NewRequest(&daemonv1.GetGitHubRepoRequest{
		Repo: &daemonv1.GitHubRepoRef{Owner: "chovy-ai", Repo: "missing"},
	}))
	if err != nil {
		t.Fatalf("GetGitHubRepo RPC error: %v", err)
	}
	if missingRepoResp.Msg.GetCode() != ghcontract.ErrRepoNotFound.Code() {
		t.Fatalf("expected ErrRepoNotFound (%d), got %d (%s)", ghcontract.ErrRepoNotFound.Code(), missingRepoResp.Msg.GetCode(), missingRepoResp.Msg.GetMsg())
	}

	mockGH.EXPECT().
		MergePullRequest(gomock.Any(), infragh.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "batonai"}, infragh.AccountSelector{}, 42, infragh.MergePRInput{
			Method:          infragh.MergeMethodSquash,
			ExpectedHeadSHA: "abc123",
		}).
		Return(infragh.MergePRResult{}, &infragh.APIError{StatusCode: http.StatusConflict, Kind: "head_mismatch", Message: "Head branch was modified"})
	mergeResp, err := h.prClient.MergeGitHubPullRequest(t.Context(), connect.NewRequest(&daemonv1.MergeGitHubPullRequestRequest{
		Repo:            &daemonv1.GitHubRepoRef{Owner: "chovy-ai", Repo: "batonai"},
		Number:          42,
		Method:          "squash",
		ExpectedHeadSha: "abc123",
	}))
	if err != nil {
		t.Fatalf("MergeGitHubPullRequest RPC error: %v", err)
	}
	if mergeResp.Msg.GetCode() != ghcontract.ErrPRHeadMismatch.Code() {
		t.Fatalf("expected ErrPRHeadMismatch (%d), got %d", ghcontract.ErrPRHeadMismatch.Code(), mergeResp.Msg.GetCode())
	}

	mockGH.EXPECT().
		GetIssue(gomock.Any(), infragh.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "batonai"}, infragh.AccountSelector{}, 99).
		Return(infragh.Issue{}, &infragh.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "Not Found"})
	issueResp, err := h.issueClient.GetGitHubIssue(t.Context(), connect.NewRequest(&daemonv1.GetGitHubIssueRequest{
		Repo:   &daemonv1.GitHubRepoRef{Owner: "chovy-ai", Repo: "batonai"},
		Number: 99,
	}))
	if err != nil {
		t.Fatalf("GetGitHubIssue RPC error: %v", err)
	}
	if issueResp.Msg.GetCode() != ghcontract.ErrIssueNotFound.Code() {
		t.Fatalf("expected ErrIssueNotFound (%d), got %d", ghcontract.ErrIssueNotFound.Code(), issueResp.Msg.GetCode())
	}

	mockGH.EXPECT().
		SearchPullRequests(gomock.Any(), infragh.AccountSelector{}, gomock.Any()).
		Return(infragh.PullRequestPage{
			PullRequests: []infragh.PullRequest{{Host: "github.com", Owner: "chovy-ai", Repo: "batonai", Number: 7, Title: "PR 7"}},
			PageInfo:     infragh.PageInfo{TotalCount: 1},
		}, nil)
	searchResp, err := h.prClient.SearchGitHubPullRequests(t.Context(), connect.NewRequest(&daemonv1.SearchGitHubPullRequestsRequest{
		Host:         "github.com",
		Involvement:  "involved",
		IncludeStats: true,
	}))
	if err != nil || searchResp.Msg.GetCode() != 0 || len(searchResp.Msg.GetData().GetPullRequests()) != 1 {
		t.Fatalf("SearchGitHubPullRequests: (%+v, %v)", searchResp.Msg, err)
	}

	mockGH.EXPECT().
		DeletePRBranch(gomock.Any(), infragh.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "batonai"}, infragh.AccountSelector{}, 42, "abc123").
		Return(infragh.DeleteBranchResult{}, &infragh.APIError{StatusCode: http.StatusConflict, Kind: "branch_head_moved", Message: "moved"})
	delBranchResp, err := h.prClient.DeleteGitHubPRBranch(t.Context(), connect.NewRequest(&daemonv1.DeleteGitHubPRBranchRequest{
		Repo:            &daemonv1.GitHubRepoRef{Owner: "chovy-ai", Repo: "batonai"},
		Number:          42,
		ExpectedHeadSha: "abc123",
	}))
	if err != nil || delBranchResp.Msg.GetCode() != ghcontract.ErrBranchHeadMoved.Code() {
		t.Fatalf("expected ErrBranchHeadMoved (%d), got (%+v, %v)", ghcontract.ErrBranchHeadMoved.Code(), delBranchResp.Msg, err)
	}

	mockGH.EXPECT().
		GetRepoFileContent(gomock.Any(), infragh.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "batonai"}, infragh.AccountSelector{}, "sha1", "missing.go", 0).
		Return(infragh.RepoFileContent{}, &infragh.APIError{StatusCode: http.StatusNotFound, Kind: "not_found", Message: "not found"})
	fileResp, err := h.repoClient.GetGitHubRepoFileContent(t.Context(), connect.NewRequest(&daemonv1.GetGitHubRepoFileContentRequest{
		Repo: &daemonv1.GitHubRepoRef{Owner: "chovy-ai", Repo: "batonai"},
		Ref:  "sha1",
		Path: "missing.go",
	}))
	if err != nil || fileResp.Msg.GetCode() != ghcontract.ErrFileNotFound.Code() {
		t.Fatalf("expected ErrFileNotFound (%d), got (%+v, %v)", ghcontract.ErrFileNotFound.Code(), fileResp.Msg, err)
	}
}

func assertStreamEventType(t *testing.T, c stream.Client, wantTopic, wantType string) {
	t.Helper()
	select {
	case delivery := <-c.Deliveries():
		for _, frame := range delivery {
			if frame.Event == nil || frame.Event.Topic != wantTopic {
				continue
			}
			raw, err := json.Marshal(frame.Payload)
			if err != nil {
				t.Fatalf("marshal frame payload: %v", err)
			}
			var envelope struct {
				Type string `json:"type"`
			}
			if err := json.Unmarshal(raw, &envelope); err != nil {
				t.Fatalf("unmarshal frame payload: %v", err)
			}
			if envelope.Type == wantType {
				return
			}
			t.Fatalf("unexpected stream event type: got %q, want %q", envelope.Type, wantType)
		}
		t.Fatalf("delivery had no matching event on topic %q", wantTopic)
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for stream event %q on topic %q", wantType, wantTopic)
	}
}

func initTempGitRepo(t *testing.T) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "repo")
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatalf("mkdir repo: %v", err)
	}
	for _, cmd := range []*exec.Cmd{
		exec.CommandContext(t.Context(), "git", "init", "-b", "main"),
		exec.CommandContext(t.Context(), "git", "remote", "add", "origin", "git@github.com:chovy-ai/batonai.git"),
		exec.CommandContext(t.Context(), "git", "remote", "add", "upstream", "https://github.com/upstream-org/batonai.git"),
	} {
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v: %s", cmd.Args, err, out)
		}
	}
	return dir
}
