package agentmemoryimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"

	_ "modernc.org/sqlite"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
)

// ReadIndex returns the complete index from the current entries and repairs the derived file.
func (s *Service) ReadIndex(ctx context.Context, id string) (string, error) {
	defer s.lock(id)()
	entries, err := s.entries(ctx, id)
	if err != nil {
		return "", err
	}
	indexPath, err := s.memoryPath(id, "MEMORY.md")
	if err != nil {
		return "", err
	}
	index, _ := agentmemory.FormatIndex(entries, 0)
	current, err := readFile(indexPath)
	if err != nil && !errors.Is(err, agentmemory.ErrNotFound) {
		return "", err
	}
	if string(current) != index {
		if err := atomicWrite(indexPath, []byte(index)); err != nil {
			return "", err
		}
	}
	return index, nil
}

func (s *Service) refresh(ctx context.Context, id string) {
	ctx = context.WithoutCancel(ctx)
	if err := s.refreshIndexes(ctx, id); err != nil {
		s.logger.WarnContext(ctx, "refresh derived memory indexes", "agent_id", id, "error", err)
	}
}

func (s *Service) refreshIndexes(ctx context.Context, id string) error {
	entries, err := s.entries(ctx, id)
	if err != nil {
		return err
	}
	index, err := s.memoryPath(id, "MEMORY.md")
	if err != nil {
		return err
	}
	document, _ := agentmemory.FormatIndex(entries, 0)
	if err := atomicWrite(index, []byte(document)); err != nil {
		return err
	}
	db, err := s.indexDB(id)
	if err != nil {
		return err
	}
	return errors.Join(rebuildIndex(ctx, db, entries), closeIndex(db))
}

func (s *Service) indexDB(id string) (*sql.DB, error) {
	path, err := s.memoryPath(id, ".batonai/index.db")
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, fmt.Errorf("create memory search directory: %w", err)
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, fmt.Errorf("open memory search database: %w", err)
	}
	return db, nil
}

func closeIndex(db *sql.DB) error {
	if err := db.Close(); err != nil {
		return fmt.Errorf("close memory search database: %w", err)
	}
	return nil
}

func rebuildIndex(ctx context.Context, db *sql.DB, entries []agentmemory.Entry) (err error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin memory index rebuild: %w", err)
	}
	defer func() {
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("roll back memory index rebuild: %w", rollback))
		}
	}()
	for _, query := range []string{
		"CREATE VIRTUAL TABLE IF NOT EXISTS entry USING fts5(path UNINDEXED, title, description, body)",
		"DELETE FROM entry",
	} {
		if _, err := tx.ExecContext(ctx, query); err != nil {
			return fmt.Errorf("reset memory search index: %w", err)
		}
	}
	for i := range entries {
		entry := &entries[i]
		if _, err := tx.ExecContext(ctx, "INSERT INTO entry VALUES (?, ?, ?, ?)", entry.Path, entry.Title, entry.Description, entry.Body); err != nil {
			return fmt.Errorf("index memory entry: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit memory search index: %w", err)
	}
	return nil
}

// Search queries titles, descriptions and bodies. Rebuilding from the source
// files also repairs an index left stale by an interrupted write.
func (s *Service) Search(ctx context.Context, id, query string) (hits []agentmemory.Hit, err error) {
	defer s.lock(id)()
	entries, err := s.entries(ctx, id)
	if err != nil || len(entries) == 0 {
		return nil, err
	}
	db, err := s.indexDB(id)
	if err != nil {
		return nil, err
	}
	defer func() { err = errors.Join(err, closeIndex(db)) }()
	if err := rebuildIndex(ctx, db, entries); err != nil {
		return nil, err
	}
	hits, err = searchIndex(ctx, db, query)
	if err != nil {
		return nil, err
	}
	return appendSubstringHits(hits, entries, query), nil
}

const searchLimit = 10

func searchIndex(ctx context.Context, db *sql.DB, query string) (hits []agentmemory.Hit, err error) {
	terms := strings.Fields(query)
	for i, term := range terms {
		terms[i] = `"` + strings.ReplaceAll(term, `"`, `""`) + `"`
	}
	if len(terms) == 0 {
		return nil, nil
	}
	rows, err := db.QueryContext(ctx, "SELECT path, title, snippet(entry, -1, '[', ']', '…', 12) FROM entry WHERE entry MATCH ? ORDER BY rank, path LIMIT ?", strings.Join(terms, " "), searchLimit)
	if err != nil {
		return nil, fmt.Errorf("query memory search index: %w", err)
	}
	defer func() {
		if closeErr := rows.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close memory search rows: %w", closeErr))
		}
	}()
	for rows.Next() {
		var hit agentmemory.Hit
		if err := rows.Scan(&hit.Path, &hit.Title, &hit.Snippet); err != nil {
			return nil, fmt.Errorf("read memory search result: %w", err)
		}
		hits = append(hits, hit)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate memory search results: %w", err)
	}
	return hits, nil
}

func appendSubstringHits(hits []agentmemory.Hit, entries []agentmemory.Entry, query string) []agentmemory.Hit {
	if len(hits) >= searchLimit {
		return hits
	}
	seen := make(map[string]bool, len(hits))
	for _, hit := range hits {
		seen[hit.Path] = true
	}
	query = strings.ToLower(query)
	for i := range entries {
		entry := &entries[i]
		if seen[entry.Path] {
			continue
		}
		snippet, found := findSnippet(entry, query)
		if !found {
			continue
		}
		hits = append(hits, agentmemory.Hit{Path: entry.Path, Title: entry.Title, Snippet: snippet})
		if len(hits) == searchLimit {
			break
		}
	}
	return hits
}

func findSnippet(entry *agentmemory.Entry, query string) (string, bool) {
	for _, field := range []string{entry.Title, entry.Description, entry.Body} {
		prefix, _, found := strings.Cut(strings.ToLower(field), query)
		if !found {
			continue
		}
		text := []rune(field)
		start := max(0, utf8.RuneCountInString(prefix)-30)
		end := min(start+60+utf8.RuneCountInString(query), len(text))
		return string(text[start:end]), true
	}
	return "", false
}
