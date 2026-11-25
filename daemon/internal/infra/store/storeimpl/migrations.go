package storeimpl

import (
	"context"
	"database/sql"
	"fmt"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
)

const (
	managedHomeVersion      = 5
	agentDefinitionVersion  = 6
	lastConversationPreview = 18
)

// Earlier conversation preview builds used migration slots that main assigned
// to managed session homes and agent definitions. An unmistakable preview
// column plus a missing upstream schema identifies the affected builds.
func applyMigrations(ctx context.Context, db *sql.DB, current int, files []migrate.File) error {
	if current >= managedHomeVersion && current <= lastConversationPreview {
		var preview, home, agents bool
		err := db.QueryRowContext(ctx, `SELECT
			EXISTS(SELECT 1 FROM pragma_table_info('conversation') WHERE name = 'last_turn_sent_at'),
			EXISTS(SELECT 1 FROM pragma_table_info('session') WHERE name = 'home'),
			EXISTS(SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'agent')`).Scan(&preview, &home, &agents)
		if err != nil {
			return fmt.Errorf("inspect conversation preview database: %w", err)
		}
		if preview && !agents {
			if current >= len(files) || (!home && current+1 >= len(files)) {
				return fmt.Errorf("invalid migration version %d for conversation preview", current)
			}
			current, files = reconcilePreviewHistory(current, files, home)
		}
	}
	if err := migrate.Apply(ctx, db, current, files); err != nil {
		return fmt.Errorf("apply ordered schema migrations: %w", err)
	}
	return nil
}

func reconcilePreviewHistory(current int, files []migrate.File, home bool) (int, []migrate.File) {
	files = slices.Clone(files)
	missing := files[agentDefinitionVersion-1].SQL
	if !home {
		// Record both inserted versions with both upstream changes in one transaction.
		current++
		missing = files[managedHomeVersion-1].SQL + "\n" + missing +
			fmt.Sprintf("\nINSERT INTO schema_migrations(version) VALUES (%d);", current)
	}
	files[current].SQL = missing
	return current, files
}
