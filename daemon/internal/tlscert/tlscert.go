// Package tlscert provides the daemon's persistent loopback TLS identity.
package tlscert

import "crypto/tls"

// Identity holds the server keypair and the public certificate sent at readiness.
type Identity struct {
	Certificate tls.Certificate
	PEM         string
	Fingerprint string
}

// Store loads or rotates the keypair on disk. Calls on one store are serialized.
type Store interface {
	// Load creates the certificate directory when necessary. It returns file or generation errors.
	Load() (Identity, error)
}
