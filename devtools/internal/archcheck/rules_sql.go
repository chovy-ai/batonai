package archcheck

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
)

type sqlTokenKind int

const (
	tokWord sqlTokenKind = iota
	tokLParen
	tokRParen
	tokComma
	tokSemicolon
	tokOther
)

type sqlToken struct {
	Kind sqlTokenKind
	Text string
	Line int
}

type tableRef struct {
	Name string
	Line int
}

// ownedTables returns the canonical zero-overlap table ownership map for daemon persistence queries.
func ownedTables() map[string]map[string]bool {
	return map[string]map[string]bool{
		"modules/example": {
			"example_records": true,
		},
		"modules/agent": {
			"agent":                      true,
			"skill":                      true,
			"skill_file":                 true,
			"agent_skill":                true,
			"agent_session":              true,
			"agent_session_list_counter": true,
		},
		"modules/issue": {
			"project":              true,
			"project_resource":     true,
			"project_list_counter": true,
			"issue_status":         true,
			"issue":                true,
			"issue_counter":        true,
			"issue_file":           true,
			"issue_task":           true,
			"issue_comment":        true,
			"issue_comment_file":   true,
			"issue_activity":       true,
			"issue_label":          true,
			"issue_to_label":       true,
		},
		"modules/delegation": {
			"delegation_task": true, "delegation_round": true, "delegation_question": true, "delegation_grant": true, "delegation_grant_use": true,
		},
		"modules/im": {
			"im_bot":             true,
			"im_binding":         true,
			"im_inbound_dedup":   true,
			"im_pending_message": true,
			"im_turn_delivery":   true,
			"im_interaction_msg": true,
		},
		"modules/agentconversation": {
			"conversation":                     true,
			"conversation_list_counter":        true,
			"conversation_project":             true,
			"conversation_creation_receipt":    true,
			"conversation_provider_permission": true,
			"conversation_compaction":          true,
			"conversation_import":              true,
			"workspace_preview_grant":          true,
		},
		"infra/filestore": {
			"file":     true,
			"file_ref": true,
		},
		"infra/agentrun": {
			"agentrun_queue":        true,
			"agentrun_submission":   true,
			"session":               true,
			"turn":                  true,
			"message":               true,
			"event":                 true,
			"message_file":          true,
			"interaction":           true,
			"agent_background_task": true,
		},
	}
}

func checkSQLOwnership(root string) (violations []Violation, retErr error) {
	internalDir := filepath.Join(root, "daemon", "internal")
	if _, err := os.Stat(internalDir); err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("stat daemon/internal: %w", err)
	}
	rootFS, err := os.OpenRoot(root)
	if err != nil {
		return nil, fmt.Errorf("open root %s: %w", root, err)
	}
	defer func() {
		if closeErr := rootFS.Close(); closeErr != nil {
			retErr = errors.Join(retErr, fmt.Errorf("close root %s: %w", root, closeErr))
		}
	}()
	return walkSQLQueries(root, internalDir, rootFS, ownedTables())
}

func walkSQLQueries(root, internalDir string, rootFS *os.Root, owners map[string]map[string]bool) ([]Violation, error) {
	var violations []Violation
	err := filepath.WalkDir(internalDir, func(abs string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if d.IsDir() {
			if d.Name() == "migrations" || d.Name() == "testdata" || strings.HasPrefix(d.Name(), ".") {
				return filepath.SkipDir
			}
			return nil
		}
		if d.Name() != "queries.sql" {
			return nil
		}
		rel, relErr := filepath.Rel(root, abs)
		if relErr != nil {
			return fmt.Errorf("rel path %s: %w", abs, relErr)
		}
		relSlash := filepath.ToSlash(rel)
		content, readErr := rootFS.ReadFile(relSlash)
		if readErr != nil {
			return fmt.Errorf("read %s: %w", relSlash, readErr)
		}
		violations = append(violations, validateQueriesFile(relSlash, string(content), owners)...)
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("walk daemon/internal for queries.sql: %w", err)
	}
	return violations, nil
}

func validateQueriesFile(relPath, content string, owners map[string]map[string]bool) []Violation {
	ownerKey, ok := sqlOwnerKey(relPath)
	if !ok {
		return []Violation{formatViolation(
			"GO-SQL-OWNER",
			relPath,
			1,
			relPath+" is outside a module or infra persistence directory.",
			"Place queries.sql only under modules/<mod>/internal/data/persistence/ or infra/<cap>/<cap>impl/persistence/.",
			"§9.3.13",
		)}
	}
	allowed, registered := owners[ownerKey]
	if !registered {
		return []Violation{formatViolation(
			"GO-SQL-OWNER",
			relPath,
			1,
			fmt.Sprintf("%s belongs to %s which has no registered tables in the ownership table.", relPath, ownerKey),
			"Register the module's owned tables in devtools/internal/archcheck/rules_sql.go.",
			"§9.3.13",
		)}
	}
	var violations []Violation
	for _, ref := range extractSQLTables(content) {
		if !allowed[ref.Name] {
			violations = append(violations, formatViolation(
				"GO-SQL-OWNER",
				relPath,
				ref.Line,
				fmt.Sprintf("%s references table %q which is not owned by %s.", relPath, ref.Name, ownerKey),
				"Access another module's data through its contract package instead of querying its tables directly.",
				"§9.3.13",
			))
		}
	}
	return violations
}

func sqlOwnerKey(relPath string) (string, bool) {
	loc, ok := parseDaemonLoc(filepath.ToSlash(filepath.Dir(relPath)))
	if !ok || !loc.isPersistence() {
		return "", false
	}
	return loc.Layer + "/" + loc.Name, true
}

func extractSQLTables(sqlText string) []tableRef {
	tokens := tokenizeSQL(sqlText)
	var refs []tableRef
	start := 0
	for i, tok := range tokens {
		if tok.Kind == tokSemicolon {
			refs = append(refs, extractStatementTables(tokens[start:i])...)
			start = i + 1
		}
	}
	if start < len(tokens) {
		refs = append(refs, extractStatementTables(tokens[start:])...)
	}
	return refs
}

func extractStatementTables(stmt []sqlToken) []tableRef {
	if len(stmt) == 0 {
		return nil
	}
	ctes := collectCTENames(stmt)
	var refs []tableRef
	for i := range stmt {
		if ref, ok := statementTableAt(stmt, i); ok && !ctes[ref.Name] {
			refs = append(refs, ref)
		}
	}
	return refs
}

func statementTableAt(stmt []sqlToken, i int) (tableRef, bool) {
	if stmt[i].Kind != tokWord {
		return tableRef{}, false
	}
	switch strings.ToUpper(stmt[i].Text) {
	case "FROM", "JOIN":
		return nextTableIdent(stmt, i+1, true)
	case "INTO":
		if !isInsertInto(stmt, i) {
			return tableRef{}, false
		}
		return nextTableIdent(stmt, i+1, false)
	case "UPDATE":
		if i > 0 && stmt[i-1].Kind == tokWord && strings.EqualFold(stmt[i-1].Text, "DO") {
			return tableRef{}, false
		}
		return nextTableIdent(stmt, skipOptionalOrAction(stmt, i+1), false)
	default:
		return tableRef{}, false
	}
}

func collectCTENames(stmt []sqlToken) map[string]bool {
	ctes := make(map[string]bool)
	depth := 0
	for i := range stmt {
		switch stmt[i].Kind {
		case tokLParen:
			depth++
			continue
		case tokRParen:
			depth--
			continue
		case tokWord, tokComma, tokSemicolon, tokOther:
		}
		if depth == 0 && stmt[i].Kind == tokWord && strings.EqualFold(stmt[i].Text, "WITH") {
			parseWithClause(stmt, i+1, ctes)
		}
	}
	return ctes
}

func parseWithClause(stmt []sqlToken, idx int, ctes map[string]bool) {
	if isWordFold(stmt, idx, "RECURSIVE") {
		idx++
	}
	for idx < len(stmt) && stmt[idx].Kind == tokWord {
		cteName := normalizeIdent(stmt[idx].Text)
		idx = skipOptionalParenBlock(stmt, idx+1)
		if !isWordFold(stmt, idx, "AS") {
			return
		}
		ctes[cteName] = true
		idx = skipOptionalMaterialized(stmt, idx+1)
		idx = skipOptionalParenBlock(stmt, idx)
		if idx >= len(stmt) || stmt[idx].Kind != tokComma {
			return
		}
		idx++
	}
}

func isWordFold(stmt []sqlToken, idx int, word string) bool {
	return idx < len(stmt) && stmt[idx].Kind == tokWord && strings.EqualFold(stmt[idx].Text, word)
}

func skipOptionalMaterialized(stmt []sqlToken, idx int) int {
	if isWordFold(stmt, idx, "NOT") {
		idx++
	}
	if isWordFold(stmt, idx, "MATERIALIZED") {
		idx++
	}
	return idx
}

func skipOptionalParenBlock(stmt []sqlToken, idx int) int {
	if idx >= len(stmt) || stmt[idx].Kind != tokLParen {
		return idx
	}
	depth := 1
	idx++
	for idx < len(stmt) && depth > 0 {
		switch stmt[idx].Kind {
		case tokLParen:
			depth++
		case tokRParen:
			depth--
		case tokWord, tokComma, tokSemicolon, tokOther:
		}
		idx++
	}
	return idx
}

func isInsertInto(stmt []sqlToken, intoIdx int) bool {
	if intoIdx <= 0 {
		return false
	}
	prev := stmt[intoIdx-1]
	if prev.Kind == tokWord && (strings.EqualFold(prev.Text, "INSERT") || strings.EqualFold(prev.Text, "REPLACE")) {
		return true
	}
	// Handle INSERT OR IGNORE/REPLACE/ABORT/ROLLBACK/FAIL INTO.
	if intoIdx >= 3 &&
		stmt[intoIdx-3].Kind == tokWord && strings.EqualFold(stmt[intoIdx-3].Text, "INSERT") &&
		stmt[intoIdx-2].Kind == tokWord && strings.EqualFold(stmt[intoIdx-2].Text, "OR") {
		return true
	}
	return false
}

func skipOptionalOrAction(stmt []sqlToken, idx int) int {
	if idx+1 < len(stmt) && stmt[idx].Kind == tokWord && strings.EqualFold(stmt[idx].Text, "OR") && stmt[idx+1].Kind == tokWord {
		return idx + 2
	}
	return idx
}

func nextTableIdent(stmt []sqlToken, idx int, skipTableFunc bool) (tableRef, bool) {
	if idx >= len(stmt) || stmt[idx].Kind != tokWord {
		return tableRef{}, false
	}
	if skipTableFunc && idx+1 < len(stmt) && stmt[idx+1].Kind == tokLParen {
		return tableRef{}, false
	}
	name := normalizeIdent(stmt[idx].Text)
	if isSQLKeyword(name) {
		return tableRef{}, false
	}
	return tableRef{Name: name, Line: stmt[idx].Line}, true
}

func normalizeIdent(raw string) string {
	s := strings.TrimSpace(raw)
	if len(s) >= 2 && ((s[0] == '"' && s[len(s)-1] == '"') || (s[0] == '`' && s[len(s)-1] == '`')) {
		s = s[1 : len(s)-1]
	}
	return strings.ToLower(s)
}

func isSQLKeyword(lower string) bool {
	return slices.Contains([]string{"select", "values", "where", "set", "on", "as", "using"}, lower)
}

func tokenizeSQL(s string) []sqlToken {
	var tokens []sqlToken
	line := 1
	for i := 0; i < len(s); {
		var tok sqlToken
		var emit bool
		i, line, tok, emit = nextSQLToken(s, i, line)
		if emit {
			tokens = append(tokens, tok)
		}
	}
	return tokens
}

func nextSQLToken(s string, i, line int) (int, int, sqlToken, bool) {
	ch := s[i]
	if ch == '\n' {
		return i + 1, line + 1, sqlToken{}, false
	}
	if ch == ' ' || ch == '\t' || ch == '\r' {
		return i + 1, line, sqlToken{}, false
	}
	if ch == '-' && i+1 < len(s) && s[i+1] == '-' {
		return skipLineComment(s, i+2), line, sqlToken{}, false
	}
	if ch == '/' && i+1 < len(s) && s[i+1] == '*' {
		nextI, nextLine := skipBlockComment(s, i+2, line)
		return nextI, nextLine, sqlToken{}, false
	}
	if ch == '\'' {
		nextI, nextLine := skipSingleQuoted(s, i+1, line)
		return nextI, nextLine, sqlToken{Kind: tokOther, Line: nextLine}, true
	}
	if ch == '"' || ch == '`' {
		nextI, nextLine := skipQuotedIdent(s, i+1, line, ch)
		return nextI, nextLine, sqlToken{Kind: tokWord, Text: s[i:nextI], Line: line}, true
	}
	if isSQLIdentStart(ch) {
		end := scanSQLIdent(s, i)
		return end, line, sqlToken{Kind: tokWord, Text: s[i:end], Line: line}, true
	}
	return i + 1, line, punctSQLToken(ch, line), true
}

func skipLineComment(s string, i int) int {
	for i < len(s) && s[i] != '\n' {
		i++
	}
	return i
}

func skipBlockComment(s string, i, line int) (int, int) {
	for i+1 < len(s) && (s[i] != '*' || s[i+1] != '/') {
		if s[i] == '\n' {
			line++
		}
		i++
	}
	return min(i+2, len(s)), line
}

func skipSingleQuoted(s string, i, line int) (int, int) {
	for i < len(s) {
		if s[i] == '\n' {
			line++
		}
		if s[i] == '\'' {
			if i+1 < len(s) && s[i+1] == '\'' {
				i += 2
				continue
			}
			return i + 1, line
		}
		i++
	}
	return i, line
}

func skipQuotedIdent(s string, i, line int, quote byte) (int, int) {
	for i < len(s) && s[i] != quote {
		if s[i] == '\n' {
			line++
		}
		i++
	}
	if i < len(s) {
		i++
	}
	return i, line
}

func scanSQLIdent(s string, i int) int {
	for i < len(s) && isSQLIdentPart(s[i]) {
		i++
	}
	return i
}

func punctSQLToken(ch byte, line int) sqlToken {
	switch ch {
	case '(':
		return sqlToken{Kind: tokLParen, Text: "(", Line: line}
	case ')':
		return sqlToken{Kind: tokRParen, Text: ")", Line: line}
	case ',':
		return sqlToken{Kind: tokComma, Text: ",", Line: line}
	case ';':
		return sqlToken{Kind: tokSemicolon, Text: ";", Line: line}
	default:
		return sqlToken{Kind: tokOther, Text: string(ch), Line: line}
	}
}

func isSQLIdentStart(c byte) bool {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_'
}

func isSQLIdentPart(c byte) bool {
	return isSQLIdentStart(c) || (c >= '0' && c <= '9')
}

func checkMigrations(ctx context.Context, root string) []Violation {
	const migrationDir = "daemon/internal/infra/store/migrations/"
	mergeBase, err := gitMergeBase(ctx, root)
	if err != nil {
		return []Violation{formatViolation(
			"GO-MIGRATE",
			migrationDir,
			1,
			"Cannot find the merge base of HEAD and origin/main to compare committed migrations.",
			"Fetch origin/main and its history before checking migrations.",
			"§9.3.10",
		)}
	}
	changed := make(map[string]bool)
	for _, rev := range []string{mergeBase, "HEAD"} {
		out, diffErr := gitDiffMigrations(ctx, root, rev, migrationDir)
		if diffErr != nil {
			return []Violation{formatViolation(
				"GO-MIGRATE",
				migrationDir,
				1,
				fmt.Sprintf("Cannot diff migrations against %s: %v", rev, diffErr),
				"Ensure git history is available before checking migrations.",
				"§9.3.10",
			)}
		}
		for file := range strings.SplitSeq(out, "\n") {
			file = strings.TrimSpace(file)
			if strings.HasSuffix(file, ".sql") {
				changed[file] = true
			}
		}
	}
	var violations []Violation
	for file := range changed {
		violations = append(violations, formatViolation(
			"GO-MIGRATE",
			file,
			1,
			file+" changes or deletes a committed migration.",
			"Restore the committed migration and add a new numbered migration.",
			"§9.3.10",
		))
	}
	return violations
}

func gitMergeBase(ctx context.Context, root string) (string, error) {
	cmd := exec.CommandContext(ctx, "git", "merge-base", "HEAD", "origin/main")
	cmd.Dir = root
	out, err := cmd.Output()
	if err != nil {
		return "", fmt.Errorf("git merge-base: %w", err)
	}
	return strings.TrimSpace(string(out)), nil
}

func gitDiffMigrations(ctx context.Context, root, rev, migrationDir string) (string, error) {
	//nolint:gosec // rev is a git commit hash from merge-base or literal HEAD, and migrationDir is a constant path.
	cmd := exec.CommandContext(ctx, "git", "diff", "--name-only", "--no-renames", "--diff-filter=DMRT", rev, "--", migrationDir)
	cmd.Dir = root
	out, err := cmd.Output()
	if err != nil {
		return "", fmt.Errorf("git diff %s: %w", rev, err)
	}
	return strings.TrimSpace(string(out)), nil
}
