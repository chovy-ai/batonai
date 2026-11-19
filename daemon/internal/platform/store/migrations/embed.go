// Package migrations embeds the daemon's globally ordered migration history.
package migrations

import "embed"

// Files is the immutable migration filesystem included in each daemon build.
//
//go:embed *.sql
var Files embed.FS
