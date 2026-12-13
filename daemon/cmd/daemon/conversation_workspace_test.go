//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestDevBuildConversationWorkspaceReadsOnlyItsWorkingDirectory(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	cwd := t.TempDir()
	id := f.createIn(t, cwd)
	nested := filepath.Join(cwd, "notes")
	if err := os.Mkdir(nested, 0o700); err != nil {
		t.Fatal(err)
	}
	const content = "Notes from the local workspace"
	if err := os.WriteFile(filepath.Join(nested, "readme.md"), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	outside := filepath.Join(t.TempDir(), "external.txt")
	if err := os.WriteFile(outside, []byte("outside"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(cwd, "outside-link")); err != nil {
		t.Fatal(err)
	}
	root, err := f.service.ListWorkspaceDirectory(f.ctx, id, biz.WorkspaceAccess{Path: "."})
	if err != nil || len(root.Entries) != 1 || root.Entries[0].Path != "notes" || root.Entries[0].Kind != "directory" {
		t.Fatalf("workspace directory: %+v, %v", root, err)
	}
	file, err := f.service.ReadWorkspaceFile(f.ctx, id, biz.WorkspaceAccess{Path: "notes/readme.md"})
	if err != nil || file.MIMEType != "text/plain" || string(file.Content) != content {
		t.Fatalf("workspace file: %+v, %v", file, err)
	}
	if _, err := f.service.ReadWorkspaceFile(f.ctx, id, biz.WorkspaceAccess{Path: "../external.txt"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("outside relative path: %v", err)
	}
	if _, err := f.service.ReadWorkspaceFile(f.ctx, id, biz.WorkspaceAccess{Path: "outside-link"}); err == nil {
		t.Fatal("preview followed a symlink beyond the conversation root")
	}
}
