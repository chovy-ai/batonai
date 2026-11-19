// Package tlscert provides the daemon's persistent loopback TLS identity.
package tlscert

import "crypto/tls"

// Identity holds the server keypair and the public certificate sent at readiness.
type Identity struct {
	Certificate tls.Certificate
	PEM         string
	Fingerprint string
}
