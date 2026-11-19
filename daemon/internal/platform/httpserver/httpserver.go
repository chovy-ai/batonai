// Package httpserver defines the daemon's loopback HTTPS listener.
package httpserver

import "net/netip"

// Server exposes the bound address and public certificate after startup.
type Server interface {
	Addr() netip.AddrPort
	Certificate() (fingerprint, pem string)
}
