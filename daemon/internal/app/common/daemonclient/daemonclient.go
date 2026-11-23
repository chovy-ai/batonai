// Package daemonclient connects daemon subcommands, such as the stdio MCP servers, back to the
// daemon's loopback HTTPS listener. It performs no I/O until Pinned is called.
package daemonclient

import (
	"bytes"
	"context"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"
)

// Pinned returns an HTTPS client for a daemon loopback endpoint that trusts only the certificate
// whose SHA-256 fingerprint ("sha256/<base64>") the parent process supplied.
func Pinned(ctx context.Context, endpoint, fingerprint string) (*http.Client, error) {
	address, ok := strings.CutPrefix(endpoint, "https://")
	if !ok {
		return nil, errors.New("daemon endpoint must use HTTPS")
	}
	addr, err := netip.ParseAddrPort(address)
	if err != nil || addr.Addr() != netip.MustParseAddr("127.0.0.1") || addr.Port() == 0 {
		return nil, errors.New("daemon endpoint must be a loopback address")
	}
	encoded, ok := strings.CutPrefix(fingerprint, "sha256/")
	hash, err := base64.StdEncoding.Strict().DecodeString(encoded)
	if err != nil || !ok || len(hash) != sha256.Size {
		return nil, errors.New("invalid daemon certificate fingerprint")
	}
	roots, err := pinnedRoots(ctx, addr.String(), hash)
	if err != nil {
		return nil, err
	}
	return &http.Client{
		Transport: &http.Transport{
			TLSClientConfig:   &tls.Config{MinVersion: tls.VersionTLS12, RootCAs: roots},
			ForceAttemptHTTP2: true,
		},
		Timeout: 20 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}, nil
}

func pinnedRoots(ctx context.Context, address string, hash []byte) (*x509.CertPool, error) {
	roots := x509.NewCertPool()
	// The empty pool rejects the discovery handshake. Its verification error
	// carries the chain, and HTTP sends credentials only on a subsequent connection.
	dialer := &tls.Dialer{
		NetDialer: &net.Dialer{Timeout: 5 * time.Second},
		Config:    &tls.Config{MinVersion: tls.VersionTLS12, RootCAs: roots},
	}
	conn, err := dialer.DialContext(ctx, "tcp", address)
	if err == nil {
		return nil, errors.Join(errors.New("unexpectedly trusted daemon certificate"), conn.Close())
	}
	var verification *tls.CertificateVerificationError
	if !errors.As(err, &verification) || len(verification.UnverifiedCertificates) == 0 {
		return nil, fmt.Errorf("discover daemon certificate: %w", err)
	}
	certificate := verification.UnverifiedCertificates[0]
	actual := sha256.Sum256(certificate.Raw)
	if !bytes.Equal(actual[:], hash) {
		return nil, errors.New("daemon certificate fingerprint mismatch")
	}
	roots.AddCert(certificate)
	return roots, nil
}
