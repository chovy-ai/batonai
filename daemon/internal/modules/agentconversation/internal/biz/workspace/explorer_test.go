package workspace

import (
	"context"
	"errors"
	"io"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

type memTx struct{}

func (memTx) InTx(ctx context.Context, fn func(context.Context) error) error     { return fn(ctx) }
func (memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }
func (memTx) AfterCommit(context.Context, func(context.Context))                 {}

type memIDs struct{ seq byte }

func (g *memIDs) New() (uuid.UUID, error) {
	g.seq++
	var id uuid.UUID
	id[15] = g.seq
	return id, nil
}

type memConvWS struct{ cwd string }

func (c memConvWS) ReadRecord(_ context.Context, id string) (conversation.Record, error) {
	return conversation.Record{ID: id}, nil
}
func (c memConvWS) SessionCwd(context.Context, string) (string, error) { return c.cwd, nil }

type memGrantRepo struct {
	grants map[string]GrantRecord
}

func (r *memGrantRepo) UpsertWorkspaceGrant(_ context.Context, g *GrantRecord) (GrantRecord, error) {
	r.grants[g.GrantID] = *g
	return *g, nil
}

func (r *memGrantRepo) WorkspaceGrantByID(_ context.Context, convID, grantID string) (GrantRecord, bool, error) {
	g, ok := r.grants[grantID]
	return g, ok && g.ConversationID == convID, nil
}

func (r *memGrantRepo) ListWorkspaceGrants(_ context.Context, convID string) ([]GrantRecord, error) {
	var out []GrantRecord
	for _, g := range r.grants {
		if g.ConversationID == convID {
			out = append(out, g)
		}
	}
	return out, nil
}

type memFS struct {
	dirs      map[string][]DirEntry
	files     map[string]string
	resources map[string]string
	binary    bool
	topDirs   []string
}

func (f *memFS) CanonicalPath(p string) (string, error) { return p, nil }
func (f *memFS) ResolveSelection(p, kind string) (SelectionResult, error) {
	if kind == "file" {
		return SelectionResult{RootPath: "/granted", FileName: "doc.txt", RootIdentity: "1:2"}, nil
	}
	return SelectionResult{RootPath: p, RootIdentity: "1:2"}, nil
}
func (f *memFS) ReadDir(_, _, rel string) ([]DirEntry, error) { return f.dirs[rel], nil }
func (f *memFS) OpenPreviewFile(_, _, rel string, _ bool) (io.ReadCloser, error) {
	return io.NopCloser(strings.NewReader(f.files[rel])), nil
}

func (f *memFS) DetectMIME(_ []byte, _ string) (string, bool) {
	if f.binary {
		return "image/png", true
	}
	return "text/plain", false
}

func (f *memFS) HasResource(root, _, rel, kind string, _ bool) (bool, bool, error) {
	k, ok := f.resources[root+"/"+rel]
	return ok && k == kind, false, nil
}

func (f *memFS) ListTopLevelDirs(string, int) ([]string, bool, error) { return f.topDirs, false, nil }
func (f *memFS) DefaultWorkspaceDir() (string, error)                 { return "/default-ws", nil }
func (f *memFS) ResolveProjectDir(p string) (string, error)           { return p, nil }

func TestExplorerDirectoryPreviewLocateAndGrant(t *testing.T) {
	t.Parallel()
	wfs := &memFS{
		dirs: map[string][]DirEntry{
			".": {{Name: "b.txt", IsRegular: true}, {Name: "sub", IsDir: true}, {Name: "a.txt", IsRegular: true}},
		},
		files:     map[string]string{"a.txt": "hello utf8", "bin.dat": "bad\x00bytes"},
		resources: map[string]string{"/repo/sub/file.go": "file"},
		topDirs:   []string{"sub"},
	}
	grants := &memGrantRepo{grants: make(map[string]GrantRecord)}
	exp := NewExplorer(memConvWS{cwd: "/repo"}, grants, wfs, memTx{}, &memIDs{})

	// ListWorkspaceDirectory sorts directories before files.
	dir, err := exp.ListWorkspaceDirectory(t.Context(), "c1", contract.WorkspaceAccess{})
	if err != nil || len(dir.Entries) != 3 || dir.Entries[0].Kind != "directory" {
		t.Fatalf("ListWorkspaceDirectory = %+v, %v", dir, err)
	}

	// ReadWorkspaceFile reads UTF-8 text and rejects NUL-bearing non-binary content.
	file, err := exp.ReadWorkspaceFile(t.Context(), "c1", contract.WorkspaceAccess{Path: "a.txt"})
	if err != nil || string(file.Content) != "hello utf8" {
		t.Fatalf("ReadWorkspaceFile = %+v, %v", file, err)
	}
	if _, err := exp.ReadWorkspaceFile(t.Context(), "c1", contract.WorkspaceAccess{Path: "bin.dat"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("nul file err = %v, want ErrInvalidArgument", err)
	}

	// LocateWorkspaceResource resolves via relative hint and top-level project folder.
	loc, err := exp.LocateWorkspaceResource(t.Context(), "c1", contract.WorkspaceLookup{
		Path: "file.go", Kind: "file", Hints: []string{"sub/file.go"},
	})
	if err != nil || loc.Location == nil || loc.Location.Path != "sub/file.go" {
		t.Fatalf("LocateWorkspaceResource = %+v, %v", loc, err)
	}

	// GrantWorkspacePreview persists grant and rejects directory listing on exact-file grant.
	grant, err := exp.GrantWorkspacePreview(t.Context(), "c1", "/granted/doc.txt", "file")
	if err != nil || grant.Path != "doc.txt" {
		t.Fatalf("GrantWorkspacePreview = %+v, %v", grant, err)
	}
	if _, err := exp.ListWorkspaceDirectory(t.Context(), "c1", contract.WorkspaceAccess{GrantID: grant.ID}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("list on file grant err = %v, want ErrInvalidArgument", err)
	}
}
