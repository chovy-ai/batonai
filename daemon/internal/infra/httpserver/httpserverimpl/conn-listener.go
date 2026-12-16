package httpserverimpl

import (
	"fmt"
	"net"
	"sync"
)

// connListener is a net.Listener over one connection that is already established: Accept returns
// it once, then blocks until the listener or that connection closes and reports net.ErrClosed, so
// serving ends when the peer goes away.
type connListener struct {
	conns  chan *listenedConn
	closed chan struct{}
	once   sync.Once
	addr   net.Addr
}

func newConnListener(conn net.Conn) *connListener {
	l := &connListener{conns: make(chan *listenedConn, 1), closed: make(chan struct{}), addr: conn.LocalAddr()}
	l.conns <- &listenedConn{Conn: conn, listener: l}
	return l
}

// Accept implements net.Listener.
func (l *connListener) Accept() (net.Conn, error) {
	select {
	case <-l.closed:
		return nil, net.ErrClosed
	default:
	}
	select {
	case conn := <-l.conns:
		return conn, nil
	case <-l.closed:
		return nil, net.ErrClosed
	}
}

// Close implements net.Listener. It also closes the connection if Accept never handed it out.
func (l *connListener) Close() error {
	var err error
	l.once.Do(func() {
		close(l.closed)
		select {
		case conn := <-l.conns:
			if closeErr := conn.Conn.Close(); closeErr != nil {
				err = fmt.Errorf("close unserved connection: %w", closeErr)
			}
		default:
		}
	})
	return err
}

// Addr implements net.Listener.
func (l *connListener) Addr() net.Addr { return l.addr }

// listenedConn closes its listener when the server closes it.
type listenedConn struct {
	net.Conn
	listener *connListener
}

func (c *listenedConn) Close() error {
	err := c.Conn.Close()
	if closeErr := c.listener.Close(); err == nil {
		err = closeErr
	}
	return err
}
