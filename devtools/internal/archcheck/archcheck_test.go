package archcheck_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/devtools/internal/archcheck"
)

func materialize(t *testing.T, files map[string]string) string {
	t.Helper()
	root := t.TempDir()
	for rel, content := range files {
		abs := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(abs), 0o750); err != nil {
			t.Fatalf("mkdir %s: %v", rel, err)
		}
		trimmed := strings.TrimPrefix(content, "\n")
		if err := os.WriteFile(abs, []byte(trimmed), 0o600); err != nil {
			t.Fatalf("write %s: %v", rel, err)
		}
	}
	return root
}

func runRules(t *testing.T, files map[string]string) []archcheck.Violation {
	t.Helper()
	root := materialize(t, files)
	violations, err := archcheck.RunWithOptions(t.Context(), root, archcheck.Options{SkipMigrations: true})
	if err != nil {
		t.Fatalf("RunWithOptions: %v", err)
	}
	return violations
}

func assertRuleCounts(t *testing.T, violations []archcheck.Violation, want map[string]int) {
	t.Helper()
	got := make(map[string]int)
	for _, v := range violations {
		got[v.Rule]++
	}
	if len(got) != len(want) {
		t.Fatalf("unexpected violation rules:\ngot:  %v\nwant: %v\nfull:\n%s", got, want, formatAll(violations))
	}
	for rule, count := range want {
		if got[rule] != count {
			t.Fatalf("rule %s count = %d, want %d\nfull:\n%s", rule, got[rule], count, formatAll(violations))
		}
	}
}

func formatAll(violations []archcheck.Violation) string {
	var b strings.Builder
	for _, v := range violations {
		b.WriteString(v.String())
		b.WriteByte('\n')
	}
	return b.String()
}

func TestAllArchitectureRules(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		good map[string]string
		bad  map[string]string
		want map[string]int
	}{
		{
			name: "GO-LAYER-01 shared cannot import gateway, modules, or infra",
			good: map[string]string{
				"daemon/internal/shared/clock/clock.go": `
package clock
import _ "github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
`,
			},
			bad: map[string]string{
				"daemon/internal/shared/clock/clock.go": `
package clock
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/gateway/ws"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/store"
)
`,
			},
			want: map[string]int{"GO-LAYER-01": 3},
		},
		{
			name: "GO-LAYER-02 infra cannot import gateway or modules",
			good: map[string]string{
				"daemon/internal/infra/store/storeimpl/store.go": `
package storeimpl
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/stream"
)
`,
			},
			bad: map[string]string{
				"daemon/internal/infra/store/storeimpl/store.go": `
package storeimpl
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
)
`,
			},
			want: map[string]int{"GO-LAYER-02": 2},
		},
		{
			name: "GO-LAYER-03 module cross-deps allowed only in module.go and data for contract",
			good: map[string]string{
				"daemon/internal/modules/alpha/module.go": `
package alpha
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/beta/contract"
`,
				"daemon/internal/modules/alpha/internal/data/adapter.go": `
package data
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/beta/contract"
`,
				"daemon/internal/modules/beta/contract/beta.go": `
package contract
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/alpha/contract/alpha.go": `
package contract
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/beta/contract"
`,
				"daemon/internal/modules/alpha/internal/service/svc.go": `
package service
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/beta/contract"
`,
				"daemon/internal/modules/alpha/module.go": `
package alpha
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/beta"
`,
			},
			want: map[string]int{"GO-LAYER-03": 3},
		},
		{
			name: "GO-LAYER-03 cyclic module dependency detected by DAG checker",
			good: map[string]string{
				"daemon/internal/modules/a/module.go": `
package a
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/b/contract"
`,
				"daemon/internal/modules/b/module.go": `
package b
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/c/contract"
`,
				"daemon/internal/modules/c/contract/c.go": `package contract`,
			},
			bad: map[string]string{
				"daemon/internal/modules/a/module.go": `
package a
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/b/contract"
`,
				"daemon/internal/modules/b/module.go": `
package b
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/c/contract"
`,
				"daemon/internal/modules/c/module.go": `
package c
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/a/contract"
`,
			},
			want: map[string]int{"GO-LAYER-03": 1},
		},
		{
			name: "GO-LAYER-04 biz is pure domain without infra, data, service, rpc, or sql",
			good: map[string]string{
				"daemon/internal/modules/agent/internal/biz/definition/def.go": `
package definition
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	_ "github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	_ "github.com/chovy-ai/batonai/shared/errs"
)
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/agent/internal/biz/definition/def.go": `
package definition
import (
	_ "database/sql"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/store"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/persistence"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/service"
	_ "github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
)
`,
			},
			want: map[string]int{"GO-LAYER-04": 5},
		},
		{
			name: "GO-LAYER-05 gateway imports only contracts, shared, and transport infra",
			good: map[string]string{
				"daemon/internal/gateway/ws/handler.go": `
package ws
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/native"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/ticket"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	_ "github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)
`,
			},
			bad: map[string]string{
				"daemon/internal/gateway/server/server.go": `
package server
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/store"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)
`,
			},
			want: map[string]int{"GO-LAYER-05": 2},
		},
		{
			name: "GO-LAYER-06 DTO and Connect imports restricted to service, shared/rpc, and gateway",
			good: map[string]string{
				"daemon/internal/modules/file/internal/service/file.go": `
package service
import (
	_ "connectrpc.com/connect"
	_ "github.com/chovy-ai/batonai/shared/gen/baton/v1"
)
`,
				"daemon/internal/shared/rpc/reply/reply.go": `
package reply
import _ "connectrpc.com/connect"
`,
				"daemon/internal/gateway/system/handler.go": `
package system
import _ "github.com/chovy-ai/batonai/shared/gen/baton/v1"
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/file/internal/data/repo.go": `
package data
import (
	_ "connectrpc.com/connect"
	_ "github.com/chovy-ai/batonai/shared/gen/baton/v1"
)
`,
			},
			want: map[string]int{"GO-LAYER-06": 2},
		},
		{
			name: "GO-LAYER-07 goroutines and lifecycle.Runner restricted to infra (including dev build tag)",
			good: map[string]string{
				"daemon/internal/infra/stream/streamimpl/hub.go": `
package streamimpl
import "context"
type Hub struct{}
func (*Hub) Running(context.Context) error { go func() {}(); return nil }
`,
				"daemon/internal/gateway/ws/handler.go": `
package ws
type Handler struct{}
func (*Handler) serveConnection() { go func() {}() }
`,
				"daemon/internal/shared/safego/safego.go": `
package safego
func Go(fn func()) { go fn() }
`,
				"daemon/internal/shared/lifecycle/lifecycle_test.go": `
package lifecycle_test
import "context"
type stub struct{}
func (*stub) Running(context.Context) error { return nil }
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/example/internal/service/dev.go": `
//go:build dev

package service
import (
	"context"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
)
type Svc struct{ lifecycle.Runner }
func (*Svc) Running(context.Context) error { go func() {}(); return nil }
`,
				"daemon/internal/gateway/ws/handler.go": `
package ws
type Handler struct{}
func (*Handler) otherMethod() { go func() {}() }
`,
				"daemon/internal/gateway/ws/handler_test.go": `
package ws
type Handler struct{}
func (*Handler) serveConnection() { go func() {}() }
`,
			},
			want: map[string]int{"GO-LAYER-07": 5},
		},
		{
			name: "GO-MODEL-01 module contract cannot import proto, sql, store, or *impl",
			good: map[string]string{
				"daemon/internal/modules/agent/contract/agent.go": `
package contract
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	_ "github.com/chovy-ai/batonai/shared/errs"
)
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/agent/contract/agent.go": `
package contract
import (
	_ "database/sql"
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/store"
	_ "github.com/chovy-ai/batonai/shared/gen/baton/v1"
)
`,
			},
			want: map[string]int{"GO-MODEL-01": 3},
		},
		{
			name: "GO-MODEL-02 sqlc files and persistence packages stay inside owning data/impl",
			good: map[string]string{
				"daemon/internal/modules/agent/internal/data/persistence/models.go": `
// Code generated by sqlc. DO NOT EDIT.
package persistence
`,
				"daemon/internal/modules/agent/internal/data/runtime/gw.go": `
package runtime
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/persistence"
`,
				"daemon/internal/modules/agent/module.go": `
package agent
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/persistence"
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/agent/internal/service/models.go": `
// Code generated by sqlc. DO NOT EDIT.
package service
import _ "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/persistence"
`,
			},
			want: map[string]int{"GO-MODEL-02": 2},
		},
		{
			name: "GO-SQL-OWNER queries.sql may only access owned tables (handles CTE and ON CONFLICT)",
			good: map[string]string{
				"daemon/internal/modules/example/internal/data/persistence/queries.sql": `
-- name: UpsertExample :exec
WITH ranked AS (
  SELECT id FROM example_records WHERE id = ?
)
INSERT INTO example_records (id, name)
SELECT id, 'x' FROM ranked
ON CONFLICT(id) DO UPDATE SET name = excluded.name;
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/example/internal/data/persistence/queries.sql": `
-- name: SneakyJoin :many
SELECT e.id FROM example_records e
JOIN conversation c ON c.id = e.id;
-- name: SneakyUpdate :exec
UPDATE agent SET name = 'bad';
`,
				"daemon/internal/modules/example/internal/biz/queries.sql": `
SELECT * FROM example_records;
`,
			},
			want: map[string]int{"GO-SQL-OWNER": 3},
		},
		{
			name: "GO-IMPORT enforces module boundaries, *impl encapsulation, and module root privacy",
			good: map[string]string{
				"daemon/cmd/daemon/main.go": `
package main
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
)
`,
				"server/cmd/server/main.go": `
package main
import _ "github.com/chovy-ai/batonai/server/internal/info/infoimpl"
`,
			},
			bad: map[string]string{
				"daemon/internal/gateway/server/bad.go": `
package server
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	_ "github.com/chovy-ai/batonai/server/internal/info"
)
`,
				"shared/errs/bad.go": `
package errs
import _ "github.com/chovy-ai/batonai/daemon/internal/shared/clock"
`,
			},
			want: map[string]int{"GO-IMPORT": 4, "GO-LAYER-05": 2},
		},
		{
			name: "GO-DIR-01 validates daemon/internal, module, and infra directory structure",
			good: map[string]string{
				"daemon/internal/modules/alpha/module.go":                 `package alpha`,
				"daemon/internal/modules/alpha/mcp.go":                    `package alpha`,
				"daemon/internal/modules/alpha/contract/alpha.go":         `package contract`,
				"daemon/internal/modules/alpha/internal/service/svc.go":   `package service`,
				"daemon/internal/modules/alpha/internal/biz/core/core.go": `package core`,
				"daemon/internal/modules/alpha/internal/data/repo.go":     `package data`,
				"daemon/internal/infra/store/store.go":                    `package store`,
				"daemon/internal/infra/store/storeimpl/store.go":          `package storeimpl`,
				"daemon/internal/infra/store/storetest/mock.go":           `package storetest`,
				"daemon/internal/infra/store/migrations/0001_init.sql":    `CREATE TABLE t (id INT);`,
				"daemon/internal/infra/agentrun/agentrun.go":              `package agentrun`,
				"daemon/internal/infra/agentrun/adapterkit/child.go":      `package adapterkit`,
				"daemon/internal/infra/providers/claude/claude.go":        `package claude`,
				"daemon/internal/infra/providers/codex/codex.go":          `package codex`,
				"daemon/internal/gateway/server/server.go":                `package server`,
				"daemon/internal/shared/clock/clock.go":                   `package clock`,
			},
			bad: map[string]string{
				"daemon/internal/legacy/old.go":                       `package legacy`,
				"daemon/internal/modules/alpha/extra.go":              `package alpha`,
				"daemon/internal/modules/alpha/internal/misc/misc.go": `package misc`,
				"daemon/internal/infra/store/implementation/bad.go":   `package implementation`,
				"daemon/internal/infra/store/adapterkit/bad.go":       `package adapterkit`,
				"daemon/internal/infra/providers/stray.go":            `package providers`,
				"daemon/internal/infra/providers/claude/sub/bad.go":   `package sub`,
			},
			want: map[string]int{"GO-DIR-01": 7},
		},
		{
			name: "GO-DIR-02 mock *test packages allowed only in _test.go files",
			good: map[string]string{
				"daemon/internal/modules/agent/internal/data/runtime/gw_test.go": `
package runtime
import _ "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/agent/internal/data/runtime/gw.go": `
package runtime
import (
	_ "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
	_ "github.com/chovy-ai/batonai/daemon/internal/modules/example/contract/exampletest"
)
`,
			},
			want: map[string]int{"GO-DIR-02": 2},
		},
		{
			name: "GO-COMMON common packages cannot import non-common siblings in same layer",
			good: map[string]string{
				"daemon/internal/shared/common/util/util.go": `
package util
import _ "github.com/chovy-ai/batonai/daemon/internal/shared/common/other"
`,
			},
			bad: map[string]string{
				"daemon/internal/shared/common/util/util.go": `
package util
import _ "github.com/chovy-ai/batonai/daemon/internal/shared/clock"
`,
			},
			want: map[string]int{"GO-COMMON": 1},
		},
		{
			name: "GO-ERR connect.NewError and envelope.Fill confined to shared/rpc/{errmap,reply}",
			good: map[string]string{
				"daemon/internal/shared/rpc/errmap/errmap.go": `
package errmap
import "connectrpc.com/connect"
func Wrap(err error) error { return connect.NewError(connect.CodeInternal, err) }
`,
				"daemon/internal/shared/rpc/reply/reply.go": `
package reply
import "github.com/chovy-ai/batonai/shared/envelope"
func Fill(m any) { envelope.Fill(m, 0, "ok", "") }
`,
				"daemon/internal/modules/file/internal/service/file_test.go": `
package service
import "connectrpc.com/connect"
func helper(err error) error { return connect.NewError(connect.CodeInternal, err) }
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/file/internal/service/file.go": `
package service
import (
	"connectrpc.com/connect"
	. "github.com/chovy-ai/batonai/shared/envelope"
)
func Handle(err error) error { return connect.NewError(connect.CodeInvalidArgument, err) }
`,
			},
			want: map[string]int{"GO-ERR": 2},
		},
		{
			name: "GO-TIME biz code cannot call time.Now/Since/Until or uuid.New*",
			good: map[string]string{
				"daemon/internal/modules/agent/internal/biz/definition/def.go": `
package definition
import "time"
func Parse(s string) (time.Time, error) { return time.Parse(time.RFC3339, s) }
`,
				"daemon/internal/modules/agent/internal/biz/definition/def_test.go": `
package definition
import (
	"time"
	"github.com/google/uuid"
)
func now() (time.Time, uuid.UUID) { return time.Now(), uuid.New() }
`,
			},
			bad: map[string]string{
				"daemon/internal/modules/agent/internal/biz/definition/def.go": `
package definition
import (
	"time"
	"github.com/google/uuid"
)
func bad(t time.Time) (time.Time, time.Duration, time.Duration, uuid.UUID) {
	return time.Now(), time.Since(t), time.Until(t), uuid.New()
}
`,
				"daemon/internal/modules/agent/internal/biz/definition/dot.go": `
package definition
import . "time"
var _ Duration
`,
			},
			want: map[string]int{"GO-TIME": 5},
		},
		{
			name: "GO-DEVTOOLS daemon/cmd production code cannot import devtools",
			good: map[string]string{
				"daemon/cmd/daemon/main.go": `package main`,
				"daemon/cmd/daemon/main_test.go": `
package main
import _ "github.com/chovy-ai/batonai/devtools/internal/archcheck"
`,
			},
			bad: map[string]string{
				"daemon/cmd/daemon/main.go": `
package main
import _ "github.com/chovy-ai/batonai/devtools/internal/archcheck"
`,
			},
			want: map[string]int{"GO-DEVTOOLS": 1},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := runRules(t, tc.good); len(got) != 0 {
				t.Fatalf("good fixture had unexpected violations:\n%s", formatAll(got))
			}
			got := runRules(t, tc.bad)
			assertRuleCounts(t, got, tc.want)
		})
	}
}

func TestMigrationsImmutability(t *testing.T) {
	t.Parallel()
	const migrationFile = "daemon/internal/infra/store/migrations/0001_fixture.sql"
	root := materialize(t, map[string]string{
		migrationFile: "CREATE TABLE fixture (id INT);\n",
	})

	runCmd := func(cmd *exec.Cmd) {
		t.Helper()
		cmd.Dir = root
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v failed: %v\n%s", cmd.Args, err, out)
		}
	}

	runCmd(exec.CommandContext(t.Context(), "git", "init", "-q"))
	runCmd(exec.CommandContext(t.Context(), "git", "add", "."))
	runCmd(exec.CommandContext(t.Context(), "git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "base"))
	runCmd(exec.CommandContext(t.Context(), "git", "update-ref", "refs/remotes/origin/main", "HEAD"))

	// Clean committed history passes.
	violations, err := archcheck.RunWithOptions(t.Context(), root, archcheck.Options{})
	if err != nil {
		t.Fatalf("Run clean: %v", err)
	}
	if len(violations) != 0 {
		t.Fatalf("expected no violations on clean migrations, got:\n%s", formatAll(violations))
	}

	// Adding a new numbered migration passes.
	newMigration := filepath.Join(root, filepath.FromSlash("daemon/internal/infra/store/migrations/0002_add.sql"))
	if err := os.WriteFile(newMigration, []byte("CREATE TABLE extra (id INT);\n"), 0o600); err != nil {
		t.Fatalf("write new migration: %v", err)
	}
	violations, err = archcheck.RunWithOptions(t.Context(), root, archcheck.Options{})
	if err != nil {
		t.Fatalf("Run add: %v", err)
	}
	if len(violations) != 0 {
		t.Fatalf("expected no violations after adding migration, got:\n%s", formatAll(violations))
	}

	// Modifying a committed migration fails with GO-MIGRATE.
	if err := os.WriteFile(filepath.Join(root, filepath.FromSlash(migrationFile)), []byte("SELECT 1;\n"), 0o600); err != nil {
		t.Fatalf("modify migration: %v", err)
	}
	violations, err = archcheck.RunWithOptions(t.Context(), root, archcheck.Options{})
	if err != nil {
		t.Fatalf("Run modified: %v", err)
	}
	assertRuleCounts(t, violations, map[string]int{"GO-MIGRATE": 1})
	if !slices.ContainsFunc(violations, func(v archcheck.Violation) bool { return v.File == migrationFile }) {
		t.Fatalf("expected violation on %s, got:\n%s", migrationFile, formatAll(violations))
	}
}
