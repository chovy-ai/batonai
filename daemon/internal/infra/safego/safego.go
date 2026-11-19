// Package safego runs asynchronous work with an explicit panic handler.
package safego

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
