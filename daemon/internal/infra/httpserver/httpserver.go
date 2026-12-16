// Package httpserver defines the daemon's HTTP listener on loopback HTTPS or an inherited connection.
package httpserver

import "net/netip"

// Server exposes the bound address and public certificate after startup. Both are empty when it
// serves an inherited connection (`--listen fd:<n>`), which speaks plain HTTP/2.
type Server interface {
	Addr() netip.AddrPort
	Certificate() (fingerprint, pem string)
}
