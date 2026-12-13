//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestDevBuildProviderPermissionIsScopedAndAtomic(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	cwd := t.TempDir()
	codex, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agentrun.ProviderCodex, Cwd: cwd})
	if err != nil {
		t.Fatal(err)
	}
	claude, err := f.service.CreateConversation(f.ctx, &biz.CreateInput{Provider: agentrun.ProviderClaude, Cwd: cwd})
	if err != nil {
		t.Fatal(err)
	}
	auto := biz.ProviderPermission{Provider: agentrun.ProviderCodex, Mode: agentrun.PermissionModeAuto}
	fullAccess := biz.ProviderPermission{Provider: agentrun.ProviderClaude, Mode: agentrun.PermissionModeFullAccess}
	if err := f.service.SaveProviderPermission(f.ctx, codex.ID, fullAccess); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("cross-provider update: %v", err)
	}
	list, err := f.service.ListConversations(f.ctx, 0)
	if err != nil || len(list.ProviderPermissions) != 0 {
		t.Fatalf("rejected update created a preference: %+v, %v", list.ProviderPermissions, err)
	}
	if err := f.service.SaveProviderPermission(f.ctx, codex.ID, auto); err != nil {
		t.Fatal(err)
	}
	if err := f.service.SaveProviderPermission(f.ctx, "", fullAccess); err != nil {
		t.Fatal(err)
	}
	assertPermission(t, f, codex.ID, agentrun.PermissionModeAuto)
	assertPermission(t, f, claude.ID, agentrun.PermissionModeDefault)
	list, err = f.service.ListConversations(f.ctx, 0)
	if err != nil || len(list.ProviderPermissions) != 2 || list.ProviderPermissions[0] != fullAccess || list.ProviderPermissions[1] != auto {
		t.Fatalf("separate defaults: %+v, %v", list.ProviderPermissions, err)
	}
}

func assertPermission(t *testing.T, f *conversationFixture, id string, expected biz.PermissionMode) {
	t.Helper()
	row, err := f.service.GetConversation(f.ctx, id, 1)
	if err != nil || row.Settings.PermissionMode != expected {
		t.Fatalf("conversation %s permission %q, want %q. Error %v", id, row.Settings.PermissionMode, expected, err)
	}
}
