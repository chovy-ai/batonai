// Package ticket defines one-time renderer WebSocket credentials.
package ticket

// Service manages 30-second tickets. All methods are concurrency-safe.
type Service interface {
	// Issue returns a new URL-safe credential or a randomness error.
	Issue() (string, error)
	// Consume atomically removes and verifies a ticket; invalid, expired or reused values return false.
	Consume(string) bool
}
