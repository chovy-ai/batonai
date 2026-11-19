// Package safego runs asynchronous work with an explicit panic handler.
package safego

import (
	"fmt"
	"runtime/debug"
)

// Go starts fn asynchronously and calls onPanic on the same goroutine if fn panics.
func Go(fn func(), onPanic func(recovered any)) {
	go func() {
		defer func() {
			if recovered := recover(); recovered != nil {
				onPanic(recovered)
			}
		}()
		fn()
	}()
}

// PanicError describes recovered work and captures its call stack.
type PanicError struct {
	Cause error
	Stack []byte
}

func (e *PanicError) Error() string { return e.Cause.Error() }
func (e *PanicError) Unwrap() error { return e.Cause }

// Recovered preserves the panic value (wrapping an error, formatting any other value) and
// captures the current goroutine stack.
func Recovered(value any) *PanicError {
	cause, ok := value.(error)
	if !ok {
		cause = fmt.Errorf("panic value %T: %v", value, value)
	}
	return &PanicError{Cause: fmt.Errorf("recover panic: %w", cause), Stack: debug.Stack()}
}
