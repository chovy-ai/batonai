// Package scheduler runs registered daemon maintenance jobs on a daily local schedule with startup catch-up.
//
// RegisterDaily may be called before Start. Callbacks run on a background goroutine with the
// daemon lifetime context and must return promptly (for example by enqueuing onto asyncjobqueue).
package scheduler

import "context"

// Service registers recurring daily maintenance callbacks.
type Service interface {
	// RegisterDaily schedules fn to run once on startup catch-up and then once per day
	// at the local hour (0-23) returned by hour. If hour is nil or out of range, 3 (03:00) is used.
	RegisterDaily(name string, hour func(context.Context) int, fn func(context.Context))
}
