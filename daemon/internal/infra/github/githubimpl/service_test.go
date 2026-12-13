package githubimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func writeHTTP(w http.ResponseWriter, body string) {
	if _, err := io.WriteString(w, body); err != nil {
		return
	}
}

func writeHTTPf(w http.ResponseWriter, format string, args ...any) {
	if _, err := fmt.Fprintf(w, format, args...); err != nil {
		return
	}
}

func newTestClock() *clock.Manual {
	return clock.NewManual(time.Date(2026, 11, 26, 12, 0, 0, 0, time.UTC))
}

type activeWriteTx struct{}

func (activeWriteTx) ActiveWriteTx() bool { return true }

type directProcessManager struct {
	mu    sync.Mutex
	procs map[string]*os.Process
	seq   int
}

func newDirectProcessManager() *directProcessManager {
	return &directProcessManager{procs: make(map[string]*os.Process)}
}

func closeAll(files ...*os.File) {
	for _, f := range files {
		if f != nil {
			if err := f.Close(); err != nil {
				continue
			}
		}
	}
}

func (m *directProcessManager) Start(ctx context.Context, spec *process.Spec, sink process.Sink) (process.Handle, error) {
	inR, inW, err := os.Pipe()
	if err != nil {
		return process.Handle{}, err
	}
	outR, outW, err := os.Pipe()
	if err != nil {
		closeAll(inR, inW)
		return process.Handle{}, err
	}
	errR, errW, err := os.Pipe()
	if err != nil {
		closeAll(inR, inW, outR, outW)
		return process.Handle{}, err
	}

	argv := append([]string{spec.Path}, spec.Args...)
	attr := &os.ProcAttr{
		Dir:   spec.Dir,
		Env:   spec.Env,
		Files: []*os.File{inR, outW, errW},
	}
	proc, err := os.StartProcess(spec.Path, argv, attr)
	closeAll(inR, outW, errW)
	if err != nil {
		closeAll(inW, outR, errR)
		return process.Handle{}, err
	}

	m.mu.Lock()
	m.seq++
	id := fmt.Sprintf("p-%d", m.seq)
	m.procs[id] = proc
	m.mu.Unlock()

	exitCtx := context.WithoutCancel(ctx)
	go func() {
		state, waitErr := proc.Wait()
		m.mu.Lock()
		delete(m.procs, id)
		m.mu.Unlock()
		code := 0
		if waitErr == nil && state != nil {
			code = state.ExitCode()
		}
		if sink != nil {
			if err := sink.OnExit(exitCtx, id, process.ExitStatus{Code: code}); err != nil {
				return
			}
		}
	}()

	return process.Handle{
		ID:     id,
		Stdin:  inW,
		Stdout: outR,
		Stderr: errR,
	}, nil
}

func (m *directProcessManager) Signal(_ context.Context, executionID string, sig process.Signal) error {
	m.mu.Lock()
	proc := m.procs[executionID]
	m.mu.Unlock()
	if proc == nil {
		return nil
	}
	return proc.Signal(sig)
}

func writeFakeGH(t *testing.T, scriptBody string) string {
	t.Helper()
	binPath := filepath.Join(t.TempDir(), "gh")
	full := "#!/bin/sh\n" + scriptBody + "\n"
	//nolint:gosec // Test helper writes an executable fake gh stub inside t.TempDir().
	if err := os.WriteFile(binPath, []byte(full), 0o700); err != nil {
		t.Fatalf("write fake gh: %v", err)
	}
	return binPath
}

func TestGetAuthStatusJSONAndFallbackAndWriteTxGuard(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	ghJSON := writeFakeGH(t, `
case "$1" in
  --version)
    echo "gh version 2.65.0 (2026-01-10)"
    ;;
  auth)
    if [ "$2" = "status" ] && [ "$3" = "--json" ]; then
      echo '{"hosts":{"github.com":[{"state":"success","active":true,"host":"github.com","login":"octocat","tokenSource":"keyring","scopes":"repo, read:org","gitProtocol":"https"}],"ghe.corp.com":[{"state":"success","active":false,"host":"ghe.corp.com","login":"corp-bot","tokenSource":"oauth_token","scopes":"repo","gitProtocol":"ssh"}]}}'
      exit 0
    fi
    exit 1
    ;;
esac
`)

	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{ghBin: ghJSON})
	status, err := svc.GetAuthStatus(ctx)
	if err != nil {
		t.Fatalf("GetAuthStatus: %v", err)
	}
	if !status.Installed || status.GHVersion != "2.65.0" {
		t.Fatalf("unexpected status header: %+v", status)
	}
	if len(status.Accounts) != 2 {
		t.Fatalf("expected 2 accounts, got %+v", status.Accounts)
	}
	if status.Accounts[0].Host != "ghe.corp.com" || status.Accounts[1].Login != "octocat" || !status.Accounts[1].Active || status.Accounts[1].Status != "logged_in" {
		t.Fatalf("unexpected sorted accounts: %+v", status.Accounts)
	}

	// WriteTx guard must reject calls inside active SQLite write tx.
	txCtx := store.WithWriteTxMarker(ctx, activeWriteTx{})
	if _, err := svc.GetAuthStatus(txCtx); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("expected ErrInWriteTx, got %v", err)
	}

	// Fallback text parser when --json fails.
	ghLegacy := writeFakeGH(t, `
if [ "$1" = "--version" ]; then
  echo "gh version 2.40.0"
  exit 0
fi
if [ "$3" = "--json" ]; then
  echo "unknown flag: --json" >&2
  exit 1
fi
cat <<'EOF' >&2
github.com
  ✓ Logged in to github.com account legacy-user (keyring)
EOF
exit 0
`)
	legacySvc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{ghBin: ghLegacy})
	legacyStatus, err := legacySvc.GetAuthStatus(ctx)
	if err != nil {
		t.Fatalf("legacy GetAuthStatus: %v", err)
	}
	if len(legacyStatus.Accounts) != 1 || legacyStatus.Accounts[0].Login != "legacy-user" || legacyStatus.Accounts[0].Status != "logged_in" {
		t.Fatalf("unexpected legacy accounts: %+v", legacyStatus.Accounts)
	}
}

func TestLoginWithTokenRedactsSecretAndInvalidatesCache(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	stateFile := filepath.Join(t.TempDir(), "token.txt")
	if err := os.WriteFile(stateFile, []byte("gho_initial"), 0o600); err != nil {
		t.Fatalf("write state: %v", err)
	}

	ghBin := writeFakeGH(t, fmt.Sprintf(`
STATE="%s"
if [ "$1" = "--version" ]; then echo "gh version 2.65.0"; exit 0; fi
if [ "$1" = "auth" ] && [ "$2" = "token" ]; then cat "$STATE"; exit 0; fi
if [ "$1" = "auth" ] && [ "$2" = "login" ]; then
  read TOK
  if [ "$TOK" = "ghp_badsecret" ]; then
    echo "rejected token ghp_badsecret" >&2
    exit 1
  fi
  printf "%%s" "$TOK" > "$STATE"
  exit 0
fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then
  echo '{"hosts":{"github.com":[{"state":"success","active":true,"host":"github.com","login":"octocat"}]}}'
  exit 0
fi
`, stateFile))

	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{ghBin: ghBin})

	tok, err := svc.tokenFor(ctx, "github.com", "", false)
	if err != nil || tok != "gho_initial" {
		t.Fatalf("initial tokenFor = (%q, %v)", tok, err)
	}

	_, err = svc.LoginWithToken(ctx, "github.com", "ghp_badsecret")
	if !errors.Is(err, github.ErrGHLoginFailed) {
		t.Fatalf("expected ErrGHLoginFailed, got %v", err)
	}
	if strings.Contains(err.Error(), "ghp_badsecret") {
		t.Fatalf("error leaked secret token: %v", err)
	}

	status, err := svc.LoginWithToken(ctx, "github.com", "ghp_newvalid")
	if err != nil || len(status.Accounts) != 1 {
		t.Fatalf("LoginWithToken valid: (%+v, %v)", status, err)
	}
	tok2, err := svc.tokenFor(ctx, "github.com", "", false)
	if err != nil || tok2 != "ghp_newvalid" {
		t.Fatalf("expected refreshed token after login, got (%q, %v)", tok2, err)
	}
}

func TestStartLoginDeviceFlowAndCancel(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	gateFile := filepath.Join(t.TempDir(), "complete.gate")

	ghBin := writeFakeGH(t, fmt.Sprintf(`
GATE="%s"
if [ "$1" = "--version" ]; then echo "gh version 2.65.0"; exit 0; fi
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then
  echo '{"hosts":{"github.com":[{"state":"success","active":true,"host":"github.com","login":"device-user"}]}}'
  exit 0
fi
if [ "$1" = "auth" ] && [ "$2" = "login" ]; then
  echo "! First copy your one-time code: ABCD-1234" >&2
  echo "Open this URL to continue in your web browser: https://github.com/login/device" >&2
  while [ ! -f "$GATE" ]; do sleep 0.05; done
  exit 0
fi
`, gateFile))

	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{
		ghBin:           ghBin,
		loginStartupTTL: 15 * time.Second,
		loginSessionTTL: 30 * time.Second,
	})

	updates := make(chan github.LoginSession, 8)
	snap, err := svc.StartLogin(ctx, github.StartLoginInput{Host: "github.com"}, func(s github.LoginSession) {
		updates <- s
	})
	if err != nil {
		t.Fatalf("StartLogin: %v", err)
	}
	if snap.Status != github.LoginStatusAwaitingUser || snap.OneTimeCode != "ABCD-1234" || snap.VerificationURL != "https://github.com/login/device" {
		t.Fatalf("unexpected awaiting snapshot: %+v", snap)
	}

	// Second login on same host must fail with ErrGHLoginInProgress.
	if _, err := svc.StartLogin(ctx, github.StartLoginInput{Host: "github.com"}, nil); !errors.Is(err, github.ErrGHLoginInProgress) {
		t.Fatalf("expected ErrGHLoginInProgress, got %v", err)
	}

	// Complete the fake login process.
	if err := os.WriteFile(gateFile, []byte("done"), 0o600); err != nil {
		t.Fatalf("write gate: %v", err)
	}

	waitStatus := func(ch <-chan github.LoginSession, id string, want github.LoginStatus) github.LoginSession {
		t.Helper()
		deadline := time.After(15 * time.Second)
		for {
			select {
			case u := <-ch:
				if u.Status == want {
					return u
				}
			case <-deadline:
				got, getErr := svc.GetLoginSession(ctx, id)
				t.Fatalf("timed out waiting for status %q; latest=%+v err=%v", want, got, getErr)
			}
		}
	}

	completed := waitStatus(updates, snap.ID, github.LoginStatusCompleted)
	if completed.Login != "device-user" {
		t.Fatalf("expected login=device-user, got %+v", completed)
	}

	// Remove gate and verify CancelLogin transitions to cancelled and releases host lock.
	if err := os.Remove(gateFile); err != nil {
		t.Fatalf("remove gate: %v", err)
	}
	cancelUpdates := make(chan github.LoginSession, 8)
	snap2, err := svc.StartLogin(ctx, github.StartLoginInput{Host: "github.com"}, func(s github.LoginSession) {
		cancelUpdates <- s
	})
	if err != nil {
		t.Fatalf("second StartLogin: %v", err)
	}
	if err := svc.CancelLogin(ctx, snap2.ID); err != nil {
		t.Fatalf("CancelLogin: %v", err)
	}
	waitStatus(cancelUpdates, snap2.ID, github.LoginStatusCancelled)
}

func TestTokenRetryOn401AndErrorMapping(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	counterFile := filepath.Join(t.TempDir(), "count")
	ghBin := writeFakeGH(t, fmt.Sprintf(`
CNT_FILE="%s"
if [ "$1" = "auth" ] && [ "$2" = "token" ]; then
  if [ ! -f "$CNT_FILE" ]; then
    echo 1 > "$CNT_FILE"
    echo "tok_stale"
  else
    echo "tok_fresh"
  fi
  exit 0
fi
`, counterFile))

	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		switch r.URL.Path {
		case "/repos/org/retry":
			if r.Header.Get("Authorization") == "Bearer tok_stale" {
				w.WriteHeader(http.StatusUnauthorized)
				writeHTTP(w, `{"message":"Bad credentials"}`)
				return
			}
			writeHTTP(w, `{"node_id":"R_1","name":"retry","full_name":"org/retry","html_url":"https://github.com/org/retry","default_branch":"main","owner":{"login":"org"},"permissions":{"push":true,"pull":true}}`)
		case "/repos/org/secondary":
			w.Header().Set("Retry-After", "60")
			w.WriteHeader(http.StatusForbidden)
			writeHTTP(w, `{"message":"You have exceeded a secondary rate limit"}`)
		case "/repos/org/primary":
			w.Header().Set("X-RateLimit-Remaining", "0")
			w.WriteHeader(http.StatusForbidden)
			writeHTTP(w, `{"message":"API rate limit exceeded"}`)
		case "/repos/org/scope":
			w.Header().Set("X-Accepted-OAuth-Scopes", "workflow")
			w.Header().Set("X-OAuth-Scopes", "repo, read:org")
			w.WriteHeader(http.StatusForbidden)
			writeHTTP(w, `{"message":"Resource not accessible by integration"}`)
		case "/repos/org/denied":
			w.WriteHeader(http.StatusForbidden)
			writeHTTP(w, `{"message":"Must have push access"}`)
		case "/repos/org/missing":
			w.WriteHeader(http.StatusNotFound)
			writeHTTP(w, `{"message":"Not Found"}`)
		}
	}))
	defer srv.Close()

	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{
		ghBin:       ghBin,
		restBaseURL: srv.URL,
	})

	repo, err := svc.GetRepo(ctx, github.RepoRef{Host: "github.com", Owner: "org", Repo: "retry"}, github.AccountSelector{})
	if err != nil {
		t.Fatalf("GetRepo with 401 retry: %v", err)
	}
	if repo.DefaultBranch != "main" || !repo.Permissions.Push {
		t.Fatalf("unexpected repo: %+v", repo)
	}
	if calls.Load() != 2 {
		t.Fatalf("expected 2 HTTP calls (stale + refreshed), got %d", calls.Load())
	}

	if _, err := svc.GetRepo(ctx, github.RepoRef{Owner: "org", Repo: "secondary"}, github.AccountSelector{}); !errors.Is(err, github.ErrSecondaryRateLimited) {
		t.Fatalf("expected ErrSecondaryRateLimited, got %v", err)
	}
	if _, err := svc.GetRepo(ctx, github.RepoRef{Owner: "org", Repo: "primary"}, github.AccountSelector{}); !errors.Is(err, github.ErrRateLimited) {
		t.Fatalf("expected ErrRateLimited, got %v", err)
	}
	if _, err := svc.GetRepo(ctx, github.RepoRef{Owner: "org", Repo: "scope"}, github.AccountSelector{}); !errors.Is(err, github.ErrGHInsufficientScope) {
		t.Fatalf("expected ErrGHInsufficientScope, got %v", err)
	}
	var apiErr *github.APIError
	if _, err := svc.GetRepo(ctx, github.RepoRef{Owner: "org", Repo: "denied"}, github.AccountSelector{}); !errors.As(err, &apiErr) || apiErr.Kind != "permission_denied" {
		t.Fatalf("expected permission_denied APIError, got %v", err)
	}
	if _, err := svc.GetRepo(ctx, github.RepoRef{Owner: "org", Repo: "missing"}, github.AccountSelector{}); !errors.As(err, &apiErr) || apiErr.Kind != "not_found" {
		t.Fatalf("expected not_found APIError, got %v", err)
	}
}

func TestGetCheckJobLogStripsAuthOnCrossHostRedirectAndTruncatesTail(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	var blobAuthHeader string
	blobSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		blobAuthHeader = r.Header.Get("Authorization")
		writeHTTP(w, "0123456789TAIL_CONTENT")
	}))
	defer blobSrv.Close()

	apiSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/repos/org/app/actions/jobs/99/logs" {
			http.Redirect(w, r, blobSrv.URL+"/signed-log", http.StatusFound)
			return
		}
		if r.URL.Path == "/repos/org/app/pulls/7" && r.Header.Get("Accept") == acceptDiff {
			writeHTTP(w, "diff --git a/a.go b/a.go\n+hello world\n")
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer apiSrv.Close()

	ghBin := writeFakeGH(t, `echo "gho_secret_token"`)
	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{
		ghBin:       ghBin,
		restBaseURL: apiSrv.URL,
	})

	logRes, err := svc.GetCheckJobLog(ctx, github.RepoRef{Owner: "org", Repo: "app"}, github.AccountSelector{}, 99, 12)
	if err != nil {
		t.Fatalf("GetCheckJobLog: %v", err)
	}
	if blobAuthHeader != "" {
		t.Fatalf("expected Authorization header stripped on cross-host redirect, got %q", blobAuthHeader)
	}
	if !logRes.Truncated || logRes.Content != "TAIL_CONTENT" {
		t.Fatalf("expected tail-truncated log 'TAIL_CONTENT', got %+v", logRes)
	}

	diffRes, err := svc.GetPRDiff(ctx, github.RepoRef{Owner: "org", Repo: "app"}, github.AccountSelector{}, 7, 10)
	if err != nil {
		t.Fatalf("GetPRDiff: %v", err)
	}
	if !diffRes.Truncated || diffRes.Diff != "diff --git" {
		t.Fatalf("expected head-truncated diff 'diff --git', got %+v", diffRes)
	}
}

func handleMockGraphQL(w http.ResponseWriter, r *http.Request, now string, resolvedThread *atomic.Bool) {
	var req graphqlRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	switch {
	case strings.Contains(req.Query, "pullRequests(first: $first"):
		writeHTTPf(w, `{"data":{"repository":{"pullRequests":{"totalCount":2,"pageInfo":{"endCursor":"CUR_PR_1","hasNextPage":true},"nodes":[{"id":"PR_node_42","number":42,"url":"https://github.com/org/app/pull/42","title":"Add GitHub infra","state":"OPEN","isDraft":false,"baseRefName":"main","headRefName":"codex/gh","headRefOid":"abc123","additions":10,"deletions":2,"changedFiles":3,"mergeable":"MERGEABLE","mergeStateStatus":"CLEAN","reviewDecision":"APPROVED","createdAt":"%s","updatedAt":"%s","author":{"login":"octocat","name":"Octo Cat","__typename":"User"},"comments":{"totalCount":2},"labels":{"nodes":[{"name":"backend","color":"00ff00"}]},"assignees":{"nodes":[]},"reviewRequests":{"nodes":[]},"commits":{"nodes":[{"commit":{"statusCheckRollup":{"state":"SUCCESS"}}}]}}]}}}}`, now, now)
	case strings.Contains(req.Query, "statusCheckRollup") && strings.Contains(req.Query, "contexts(first: 100"):
		writeHTTP(w, `{"data":{"repository":{"pullRequest":{"headRefOid":"abc123","commits":{"nodes":[{"commit":{"statusCheckRollup":{"contexts":{"pageInfo":{"endCursor":"","hasNextPage":false},"nodes":[{"__typename":"CheckRun","id":"CR_1","databaseId":501,"name":"go-test","status":"COMPLETED","conclusion":"SUCCESS","isRequired":true,"checkSuite":{"databaseId":88,"workflowRun":{"databaseId":777,"workflow":{"name":"CI"}}}},{"__typename":"StatusContext","id":"CS_1","context":"lint","state":"FAILURE","targetUrl":"https://ci.example/1","description":"lint failed","isRequired":false}]}}}}]}}}}}`)
	case strings.Contains(req.Query, "pullRequest(number: $number)") && strings.Contains(req.Query, "mergeStateStatus"):
		writeHTTPf(w, `{"data":{"repository":{"pullRequest":{"id":"PR_node_42","number":42,"url":"https://github.com/org/app/pull/42","title":"Add GitHub infra","body":"details","state":"OPEN","isDraft":false,"baseRefName":"main","headRefName":"codex/gh","headRefOid":"abc123","additions":10,"deletions":2,"changedFiles":3,"mergeable":"MERGEABLE","mergeStateStatus":"CLEAN","reviewDecision":"APPROVED","viewerCanUpdate":true,"viewerDidAuthor":true,"viewerCanUpdateBranch":true,"createdAt":"%s","updatedAt":"%s","author":{"login":"octocat","name":"Octo Cat","__typename":"User"},"comments":{"totalCount":2},"labels":{"nodes":[{"name":"backend","color":"00ff00"}]},"assignees":{"nodes":[]},"reviewRequests":{"nodes":[]},"reviewThreads":{"nodes":[{"isResolved":false},{"isResolved":true}]},"commits":{"nodes":[{"commit":{"statusCheckRollup":{"state":"SUCCESS"}}}]}}}}}`, now, now)
	case strings.Contains(req.Query, "reviewThreads(first: $limit"):
		writeHTTPf(w, `{"data":{"repository":{"pullRequest":{"reviewThreads":{"totalCount":1,"pageInfo":{"endCursor":"CUR1","hasNextPage":false},"nodes":[{"id":"PRRT_1","path":"a.go","line":12,"originalLine":11,"startLine":10,"startDiffSide":"RIGHT","diffSide":"RIGHT","isResolved":false,"isOutdated":false,"comments":{"nodes":[{"id":"PRRC_1","databaseId":101,"body":"nit","diffHunk":"@@ -10,3 +10,3 @@","commit":{"oid":"abc123"},"url":"https://github.com/org/app/pull/42#discussion_r101","createdAt":"%s","updatedAt":"%s","author":{"login":"rev","__typename":"User"}}]}}]}}}}}`, now, now)
	case strings.Contains(req.Query, "resolveReviewThread"):
		resolvedThread.Store(true)
		writeHTTPf(w, `{"data":{"resolveReviewThread":{"thread":{"id":"PRRT_1","path":"a.go","line":12,"diffSide":"RIGHT","isResolved":true,"isOutdated":false,"comments":{"nodes":[{"id":"PRRC_1","databaseId":101,"body":"nit","url":"https://github.com/org/app/pull/42#discussion_r101","createdAt":"%s","updatedAt":"%s","author":{"login":"rev","__typename":"User"}}]}}}}}`, now, now)
	default:
		writeHTTP(w, `{"data":{}}`)
	}
}

func newMockPRAndIssueServer(now string, deletedBranch, resolvedThread *atomic.Bool) *httptest.Server {
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/graphql" {
			handleMockGraphQL(w, r, now, resolvedThread)
			return
		}
		switch r.Method + " " + r.URL.Path {
		case "GET /repos/org/app/pulls":
			w.Header().Set("Link", `<https://api.github.com/repos/org/app/pulls?page=2>; rel="next"`)
			writeHTTPf(w, `[{"number":42,"node_id":"PR_node_42","html_url":"https://github.com/org/app/pull/42","title":"Add GitHub infra","state":"open","draft":false,"base":{"ref":"main"},"head":{"ref":"codex/gh","sha":"abc123"},"created_at":"%s","updated_at":"%s"}]`, now, now)
		case "GET /repos/org/app/pulls/42":
			writeHTTPf(w, `{"number":42,"node_id":"PR_node_42","html_url":"https://github.com/org/app/pull/42","title":"Add GitHub infra","state":"open","base":{"ref":"main"},"head":{"ref":"codex/gh","sha":"abc123"},"created_at":"%s","updated_at":"%s"}`, now, now)
		case "GET /repos/org/app/commits/abc123/check-runs":
			writeHTTP(w, `{"check_runs":[{"id":501,"node_id":"CR_1","name":"go-test","status":"completed","conclusion":"success","check_suite":{"id":88},"app":{"name":"GitHub Actions"}}]}`)
		case "GET /repos/org/app/commits/abc123/status":
			writeHTTP(w, `{"statuses":[{"node_id":"CS_1","context":"lint","state":"failure","target_url":"https://ci.example/1"}]}`)
		case "PUT /repos/org/app/pulls/42/merge":
			writeHTTP(w, `{"merged":true,"sha":"merge999","message":"Pull Request successfully merged"}`)
		case "DELETE /repos/org/app/git/refs/heads/codex/gh":
			deletedBranch.Store(true)
			w.WriteHeader(http.StatusNoContent)
		case "GET /repos/org/app/issues":
			// Second entry is a PR and must be filtered out.
			writeHTTPf(w, `[{"number":10,"node_id":"I_10","html_url":"https://github.com/org/app/issues/10","title":"Real issue","state":"open","created_at":"%s","updated_at":"%s"},{"number":42,"node_id":"PR_42","title":"A PR","state":"open","pull_request":{"url":"https://api.github.com/repos/org/app/pulls/42"},"created_at":"%s","updated_at":"%s"}]`, now, now, now, now)
		case "GET /repos/org/app/issues/42":
			writeHTTPf(w, `{"number":42,"node_id":"PR_42","title":"A PR","state":"open","pull_request":{"url":"https://api.github.com/repos/org/app/pulls/42"},"created_at":"%s","updated_at":"%s"}`, now, now)
		case "POST /repos/org/app/issues":
			writeHTTPf(w, `{"number":11,"node_id":"I_11","html_url":"https://github.com/org/app/issues/11","title":"New bug","state":"open","created_at":"%s","updated_at":"%s"}`, now, now)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
}

func TestPullRequestsAndIssuesRESTAndGraphQL(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 11, 26, 10, 0, 0, 0, time.UTC).Format(time.RFC3339)

	var deletedBranch atomic.Bool
	var resolvedThread atomic.Bool
	srv := newMockPRAndIssueServer(now, &deletedBranch, &resolvedThread)
	defer srv.Close()

	ghBin := writeFakeGH(t, `echo "gho_test_token"`)
	svc := newService(newDirectProcessManager(), newTestClock(), idgen.UUIDv7{}, nil, &serviceOptions{
		ghBin:       ghBin,
		restBaseURL: srv.URL,
		graphqlURL:  srv.URL + "/graphql",
	})
	ref := github.RepoRef{Host: "github.com", Owner: "org", Repo: "app"}
	acct := github.AccountSelector{}

	verifyPullRequestsRESTAndGraphQL(t, svc, ref, acct, &deletedBranch, &resolvedThread)
	verifyIssuesREST(t, svc, ref, acct)
}

func verifyPullRequestsRESTAndGraphQL(t *testing.T, svc *Service, ref github.RepoRef, acct github.AccountSelector, deletedBranch, resolvedThread *atomic.Bool) {
	t.Helper()
	ctx := t.Context()

	prPage, err := svc.ListPullRequests(ctx, ref, acct, &github.ListPRFilter{Status: "open", HeadBranch: "codex/gh", IncludeStats: true})
	if err != nil || len(prPage.PullRequests) != 1 || !prPage.PageInfo.HasNextPage || prPage.PageInfo.EndCursor != "CUR_PR_1" || prPage.PullRequests[0].ReviewStatus != github.ReviewStatusApproved {
		t.Fatalf("ListPullRequests: (%+v, %v)", prPage, err)
	}
	restPage, err := svc.ListPullRequests(ctx, ref, acct, &github.ListPRFilter{Status: "open", Page: github.PageInput{Page: 2, PerPage: 30}})
	if err != nil || len(restPage.PullRequests) != 1 || restPage.PageInfo.NextPage != 2 {
		t.Fatalf("ListPullRequests REST fallback: (%+v, %v)", restPage, err)
	}

	pr, err := svc.GetPullRequest(ctx, ref, acct, 42)
	if err != nil {
		t.Fatalf("GetPullRequest: %v", err)
	}
	if pr.ChecksStatus != github.ChecksStatusPassed || pr.ReviewStatus != github.ReviewStatusApproved || pr.UnresolvedThreadCount != 1 || pr.Mergeability != github.MergeabilityMergeable || !pr.ViewerCanUpdate {
		t.Fatalf("unexpected GetPullRequest aggregation: %+v", pr)
	}

	checks, err := svc.ListPRChecks(ctx, ref, acct, 42, "")
	if err != nil {
		t.Fatalf("ListPRChecks: %v", err)
	}
	if checks.ChecksStatus != github.ChecksStatusFailed || len(checks.Checks) != 2 || checks.Checks[0].WorkflowRunID != 777 || !checks.Checks[0].IsRequired {
		t.Fatalf("expected aggregated failed checks with 2 items and workflowRunId=777, got %+v", checks)
	}

	threads, err := svc.ListPRThreads(ctx, ref, acct, 42, "", 20)
	if err != nil || len(threads.Threads) != 1 || threads.Threads[0].NativeRef != "PRRT_1" || threads.Threads[0].OriginalLine != 11 || threads.Threads[0].DiffHunk == "" || threads.Threads[0].CommitID != "abc123" {
		t.Fatalf("ListPRThreads: (%+v, %v)", threads, err)
	}
	resThread, err := svc.SetPRReviewThreadResolved(ctx, ref, acct, "PRRT_1", true)
	if err != nil || !resThread.IsResolved || !resolvedThread.Load() || len(resThread.Comments) != 1 {
		t.Fatalf("SetPRReviewThreadResolved must preserve comments: (%+v, %v)", resThread, err)
	}

	merged, err := svc.MergePullRequest(ctx, ref, acct, 42, github.MergePRInput{Method: github.MergeMethodSquash, DeleteBranch: true})
	if err != nil || !merged.Merged || !deletedBranch.Load() {
		t.Fatalf("MergePullRequest: (%+v, %v, deleted=%v)", merged, err, deletedBranch.Load())
	}
}

func verifyIssuesREST(t *testing.T, svc *Service, ref github.RepoRef, acct github.AccountSelector) {
	t.Helper()
	ctx := t.Context()

	issuePage, err := svc.ListIssues(ctx, ref, acct, &github.ListIssueFilter{Status: "open"})
	if err != nil || len(issuePage.Issues) != 1 || issuePage.Issues[0].Number != 10 {
		t.Fatalf("ListIssues must filter PR items: (%+v, %v)", issuePage, err)
	}
	var apiErr *github.APIError
	if _, err := svc.GetIssue(ctx, ref, acct, 42); !errors.As(err, &apiErr) || apiErr.Kind != "not_found" {
		t.Fatalf("GetIssue on PR number should return not_found, got %v", err)
	}
	created, err := svc.CreateIssue(ctx, ref, acct, &github.CreateIssueInput{Title: "New bug"})
	if err != nil || created.Number != 11 {
		t.Fatalf("CreateIssue: (%+v, %v)", created, err)
	}
}
