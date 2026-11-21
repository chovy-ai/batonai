// Package credential defines signing and verification with a daemon-local key.
package credential

// Service signs subjects and verifies their signatures. Calls are safe after startup.
//
//go:generate go tool mockgen -destination=credentialtest/mock.go -package=credentialtest github.com/chovy-ai/batonai/daemon/internal/platform/credential Service
type Service interface {
	Sign(subject string) string
	Verify(subject, token string) bool
}
