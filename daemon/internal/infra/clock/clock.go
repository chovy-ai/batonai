// Package clock injects time readings at the daemon's state boundaries.
package clock

import "time"

// Clock returns the current time. The system implementation preserves its monotonic reading.
type Clock interface{ Now() time.Time }

// System supplies the process's wall and monotonic clocks.
type System struct{}

// Now returns the process time.
func (System) Now() time.Time { return time.Now() }

// Func is a clock backed by an optionally controlled time source.
type Func func() time.Time

// Now calls the supplied time source.
func (f Func) Now() time.Time { return f() }
