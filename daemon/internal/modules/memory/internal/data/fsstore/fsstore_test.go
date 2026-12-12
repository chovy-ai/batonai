package fsstore

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

func TestStoreLayoutScanMarkAndBrowse(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	root := t.TempDir()
	st := New(home.Paths{Root: root})

	repoRef := contract.StoreRef{OwnerKind: contract.OwnerRepository, OwnerID: "github.com/chovy-ai/batonai"}
	memDir, err := st.EnsureStore(ctx, repoRef)
	if err != nil {
		t.Fatalf("EnsureStore: %v", err)
	}
	wantDir := filepath.Join(root, "data", "repositories", "github.com", "chovy-ai", "batonai", "memory")
	if memDir != wantDir {
		t.Fatalf("memDir = %q, want %q", memDir, wantDir)
	}

	writeTestFile(t, filepath.Join(memDir, "MEMORY.md"), "# Repo\n")
	writeTestFile(t, filepath.Join(memDir, "notes", "rule.md"), "Keep it small.\n")
	if _, err := st.AppendMark(ctx, repoRef, "2026-12-12", "- [2026-12-12T10:00:00Z] session=s1 turn=1 | check"); err != nil {
		t.Fatalf("AppendMark: %v", err)
	}

	snap, err := st.ScanStore(ctx, repoRef)
	if err != nil || !snap.EntryExists || snap.EntryContent != "# Repo\n" || snap.Notes["notes/rule.md"] != "Keep it small.\n" {
		t.Fatalf("unexpected ScanStore: %+v, err=%v", snap, err)
	}
	if _, leaked := snap.Hashes["marks/2026-12-12.md"]; leaked {
		t.Fatalf("marks/ should be excluded from ScanStore hashes")
	}

	stores, err := st.ListStores(ctx)
	if err != nil || len(stores) != 1 || stores[0].PendingNotes != 1 || stores[0].PendingMarks != 1 {
		t.Fatalf("unexpected stores: %+v, err=%v", stores, err)
	}

	file, err := st.ReadFile(ctx, repoRef, "notes/rule.md")
	if err != nil || file.Content != "Keep it small.\n" {
		t.Fatalf("ReadFile: %+v, err=%v", file, err)
	}
}

func TestStoreUsageAndExportDir(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	st := New(home.Paths{Root: t.TempDir()})
	repoRef := contract.StoreRef{OwnerKind: contract.OwnerRepository, OwnerID: "github.com/chovy-ai/batonai"}
	if _, err := st.EnsureStore(ctx, repoRef); err != nil {
		t.Fatalf("EnsureStore: %v", err)
	}

	if err := st.RecordUsage(ctx, repoRef, []string{"MEMORY.md"}, time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC)); err != nil {
		t.Fatalf("RecordUsage: %v", err)
	}
	usage, err := st.ReadUsage(ctx, repoRef)
	if err != nil || usage.Files["MEMORY.md"].Count != 1 {
		t.Fatalf("ReadUsage: %+v, err=%v", usage, err)
	}

	bundle, err := st.PrepareExportDir("manifest", "usage", map[string]string{"s1": "transcript"})
	if err != nil {
		t.Fatalf("PrepareExportDir: %v", err)
	}
	if _, err := os.Stat(filepath.Join(bundle.Dir, "sessions", "s1.txt")); err != nil {
		t.Fatalf("expected exported session file: %v", err)
	}
	bundle.Cleanup()
	if _, err := os.Stat(bundle.Dir); !os.IsNotExist(err) {
		t.Fatalf("expected export dir cleaned up, stat err=%v", err)
	}
}

func TestGitRemoteResolverWorktreeAndRegular(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := t.TempDir()
	dotGit := filepath.Join(repo, ".git")
	writeTestFile(t, filepath.Join(dotGit, "config"), "[core]\n\trepositoryformatversion = 0\n[remote \"origin\"]\n\turl = git@github.com:Chovy-AI/BatonAI.git\n")

	sub := filepath.Join(repo, "a", "b")
	if err := os.MkdirAll(sub, 0o700); err != nil {
		t.Fatal(err)
	}
	remotes, err := (GitRemoteResolver{}).Remotes(ctx, sub)
	if err != nil || bizstore.ResolveGitHubRepoOwner(remotes) != "github.com/chovy-ai/batonai" {
		t.Fatalf("regular repo remotes = %+v, err=%v", remotes, err)
	}

	wt := t.TempDir()
	wtGitDir := filepath.Join(dotGit, "worktrees", "wt1")
	writeTestFile(t, filepath.Join(wtGitDir, "commondir"), "../..\n")
	writeTestFile(t, filepath.Join(wt, ".git"), "gitdir: "+wtGitDir+"\n")

	wtRemotes, err := (GitRemoteResolver{}).Remotes(ctx, wt)
	if err != nil || bizstore.ResolveGitHubRepoOwner(wtRemotes) != "github.com/chovy-ai/batonai" {
		t.Fatalf("worktree remotes = %+v, err=%v", wtRemotes, err)
	}
}

func writeTestFile(t *testing.T, p, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
}
