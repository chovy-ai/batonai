// Package archcheck enforces Go module, daemon and server layer, DAG, SQL ownership, and migration boundaries.
package archcheck

import (
	"cmp"
	"context"
	"fmt"
	"slices"
)

const repoPrefix = "github.com/chovy-ai/batonai/"

// Violation records a single architecture boundary rule failure.
type Violation struct {
	Rule    string
	File    string
	Line    int
	Message string
}

// String formats a violation in the standard checker output format.
func (v Violation) String() string {
	return fmt.Sprintf("[%s] %s:%d\n%s", v.Rule, v.File, v.Line, v.Message)
}

// Options configures optional checks for RunWithOptions.
type Options struct {
	SkipMigrations bool
}

// RunWithOptions executes Go architecture boundary checks with configurable options.
func RunWithOptions(ctx context.Context, root string, opts Options) ([]Violation, error) {
	files, err := scanWorkspace(root)
	if err != nil {
		return nil, fmt.Errorf("scan workspace: %w", err)
	}
	var violations []Violation
	violations = append(violations, checkWorkspaceRules(files)...)
	violations = append(violations, checkDaemonDirLayout(root)...)
	violations = append(violations, checkDaemonRules(files)...)
	violations = append(violations, checkModuleDAG(files)...)
	violations = append(violations, checkServerDirLayout(root)...)
	violations = append(violations, checkServerRules(files)...)

	depViolations, err := checkServerModuleDeps(root, files)
	if err != nil {
		return nil, fmt.Errorf("check server module dependencies: %w", err)
	}
	violations = append(violations, depViolations...)

	sqlViolations, err := checkSQLOwnership(root)
	if err != nil {
		return nil, fmt.Errorf("check sql ownership: %w", err)
	}
	violations = append(violations, sqlViolations...)

	if !opts.SkipMigrations {
		violations = append(violations, checkMigrations(ctx, root)...)
	}
	return normalizeViolations(violations), nil
}

func normalizeViolations(violations []Violation) []Violation {
	slices.SortFunc(violations, func(a, b Violation) int {
		if c := cmp.Compare(a.File, b.File); c != 0 {
			return c
		}
		if c := cmp.Compare(a.Line, b.Line); c != 0 {
			return c
		}
		if c := cmp.Compare(a.Rule, b.Rule); c != 0 {
			return c
		}
		return cmp.Compare(a.Message, b.Message)
	})
	return slices.Compact(violations)
}

func formatViolation(rule, file string, line int, problem, fix, section string) Violation {
	if section == "" {
		section = "§9.3.13"
	}
	return Violation{
		Rule:    rule,
		File:    file,
		Line:    line,
		Message: fmt.Sprintf("%s\nFix: %s See docs/architecture.md %s.", problem, fix, section),
	}
}
