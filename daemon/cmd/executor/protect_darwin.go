//go:build darwin

package main

// protectProcess is a no-op on macOS: the executor runs only for local development there, as the
// developer's own user, with no agent user to keep out.
func protectProcess() error { return nil }
