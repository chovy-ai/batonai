// Package credential defines signing, verification, and authenticated encryption with a daemon-local key.
package credential

import "errors"

// ErrDecryptFailed reports that sealed ciphertext failed authentication, version, or purpose checks.
var ErrDecryptFailed = errors.New("credential: decrypt failed")

// Sealer encrypts and authenticates sensitive local payloads bound to a purpose string.
type Sealer interface {
	Seal(purpose string, plaintext []byte) ([]byte, error)
	Open(purpose string, ciphertext []byte) ([]byte, error)
}

// Service signs subjects, verifies signatures, and seals local secrets. Calls are safe after startup.
//
//go:generate go tool mockgen -destination=credentialtest/mock.go -package=credentialtest github.com/chovy-ai/batonai/daemon/internal/infra/credential Service,Sealer
type Service interface {
	Sign(subject string) string
	Verify(subject, token string) bool
	Sealer
}
