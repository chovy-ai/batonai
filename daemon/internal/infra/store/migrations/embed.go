// Package migrations embeds the daemon's globally ordered migration history.
//
// Only the baseline series from 0200 is embedded (docs/session-schema-plan.md §3). The files
// 0001-0033, 0100-0101 and pending/ belong to retired histories: they stay in the repository
// because committed migrations are never changed or deleted (§9.3.10), but no build runs them,
// and a database still on them is cleared.
package migrations

import "embed"

// Files is the immutable migration filesystem included in each daemon build.
//
//go:embed 02*.sql
var Files embed.FS
