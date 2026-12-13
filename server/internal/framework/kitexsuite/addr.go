package kitexsuite

import (
	"fmt"
	"net"
)

func resolveTCPAddr(address string) (*net.TCPAddr, error) {
	addr, err := net.ResolveTCPAddr("tcp", address)
	if err != nil {
		return nil, fmt.Errorf("parse listen address %q: %w", address, err)
	}
	return addr, nil
}
