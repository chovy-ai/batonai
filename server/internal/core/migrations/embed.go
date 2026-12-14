// Package migrations embeds the numbered PostgreSQL migrations of the core service.
package migrations

import "embed"

// FS holds all SQL migration files applied by cmd/migrate.
//
//go:embed *.sql
var FS embed.FS
