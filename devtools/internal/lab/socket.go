// Package lab manages isolated daemon instances over a user-owned Unix socket.
package lab

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"connectrpc.com/connect"
	"github.com/gofrs/flock"

	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1/labv1connect"
)

const versionHeader = "X-Baton-Lab-Version"

// Paths resolves the state root and Unix socket without opening resources.
func Paths() (root, socket string, err error) {
	root = os.Getenv("BATONAI_LAB_HOME")
	if root == "" {
		dir, err := os.UserHomeDir()
		if err != nil {
			return "", "", fmt.Errorf("resolve lab user home: %w", err)
		}
		root = filepath.Join(dir, ".baton-dev", "lab")
	}
	root, err = filepath.Abs(root)
	if err != nil {
		return "", "", fmt.Errorf("resolve lab directory: %w", err)
	}
	socket = filepath.Join(root, "lab.sock")
	if len(socket) > 100 {
		socket = filepath.Join(os.TempDir(), "batonlab-"+strconv.Itoa(os.Getuid())+".sock")
	}
	return root, socket, nil
}

func version() string { return buildinfo.Version + ":" + buildinfo.Commit }

type socketTransport struct{ *http.Transport }

func (s socketTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	req = req.Clone(req.Context())
	req.Header.Set(versionHeader, version())
	res, err := s.Transport.RoundTrip(req)
	if err != nil {
		return nil, fmt.Errorf("connect to batonlab: %w", err)
	}
	return res, nil
}

// Client dials the lab Unix socket and checks the caller build version.
func Client(socket string) (labv1connect.LabServiceClient, *http.Client) {
	httpClient := &http.Client{Transport: socketTransport{&http.Transport{
		DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
			conn, err := (&net.Dialer{}).DialContext(ctx, "unix", socket)
			if err != nil {
				return nil, fmt.Errorf("dial lab socket: %w", err)
			}
			return conn, nil
		},
	}}}
	return labv1connect.NewLabServiceClient(httpClient, "http://localhost"), httpClient
}

// Serve owns the single-instance lock and serves until ctx is canceled.
func Serve(ctx context.Context, root, socket string, service *Service) (err error) {
	if err := os.MkdirAll(root, 0o700); err != nil {
		return fmt.Errorf("create lab directory: %w", err)
	}
	lock := flock.New(socket+".lock", flock.SetPermissions(0o600))
	locked, err := lock.TryLock()
	if err != nil || !locked {
		return errors.Join(errors.New("batonlab already running or cannot take lock"), err)
	}
	defer func() { err = errors.Join(err, lock.Unlock()) }()
	if err := os.Remove(socket); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove stale lab socket: %w", err)
	}
	listener, err := (&net.ListenConfig{}).Listen(ctx, "unix", socket)
	if err != nil {
		return fmt.Errorf("listen on lab socket: %w", err)
	}
	if err := os.Chmod(socket, 0o600); err != nil {
		return fmt.Errorf("restrict lab socket: %w", errors.Join(err, listener.Close()))
	}
	return serve(ctx, listener, service)
}

func serve(ctx context.Context, listener net.Listener, service *Service) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	if err := service.load(); err != nil {
		return errors.Join(err, listener.Close())
	}
	go service.collectPeriodically(ctx)
	mux := http.NewServeMux()
	path, handler := labv1connect.NewLabServiceHandler(service)
	mux.Handle(path, handler)
	mux.HandleFunc("/health", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	mux.HandleFunc("POST /restart", func(w http.ResponseWriter, _ *http.Request) {
		service.mu.Lock()
		defer service.mu.Unlock()
		for _, entry := range service.instances {
			if entry.process != nil {
				http.Error(w, "stop the active daemon instances before restarting batonlab", http.StatusConflict)
				return
			}
		}
		w.WriteHeader(http.StatusNoContent)
		if err := http.NewResponseController(w).Flush(); err != nil {
			service.logger.Warn("flush restart acknowledgment failed", "error", err)
		}
		cancel()
	})
	server := &http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path != "/restart" && req.Header.Get(versionHeader) != version() {
			http.Error(w, "batonlab version differs. Run batonctl lab restart.", http.StatusPreconditionFailed)
			return
		}
		mux.ServeHTTP(w, req)
	})}
	closed := make(chan error, 1)
	stop := context.AfterFunc(ctx, func() { closed <- server.Close() })
	err := server.Serve(listener)
	if stop() || !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("serve lab socket: %w", err)
	}
	return errors.Join(<-closed, service.closeAll(context.WithoutCancel(ctx)))
}

func rpcError(code connect.Code, err error) error { return connect.NewError(code, err) }
