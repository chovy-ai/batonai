package adapterkit

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
)

// Homes coordinates preparation and tracks live processes per provider home.
type Homes struct {
	mu    sync.Mutex
	homes map[string]*homeState
}

type homeState struct {
	prepare sync.Mutex
	active  atomic.Int64
	refs    int
}

// Start serializes preparation and launch for a home. The start function owns the
// release callback, which it must call when the process exits or fails to start.
func (h *Homes) Start(home, local string, prepare func(*os.Root, bool) error, start func(release func()) error) error {
	path, err := managedHome(home, local)
	if err != nil {
		return err
	}
	state := h.acquire(path)
	defer h.release(path, state)
	state.prepare.Lock()
	defer state.prepare.Unlock()
	if err := prepareHome(path, state.active.Load() == 0, prepare); err != nil {
		return err
	}
	h.retain(state)
	state.active.Add(1)
	release := sync.OnceFunc(func() {
		state.active.Add(-1)
		h.release(path, state)
	})
	if err := start(release); err != nil {
		return fmt.Errorf("start provider in managed home: %w", err)
	}
	return nil
}

func (h *Homes) acquire(path string) *homeState {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.homes == nil {
		h.homes = make(map[string]*homeState)
	}
	state := h.homes[path]
	if state == nil {
		state = &homeState{}
		h.homes[path] = state
	}
	state.refs++
	return state
}

func (h *Homes) retain(state *homeState) {
	h.mu.Lock()
	defer h.mu.Unlock()
	state.refs++
}

func (h *Homes) release(path string, state *homeState) {
	h.mu.Lock()
	defer h.mu.Unlock()
	state.refs--
	if state.refs == 0 {
		delete(h.homes, path)
	}
}

func managedHome(home, local string) (string, error) {
	if !filepath.IsAbs(home) {
		return "", errors.New("provider home must be absolute")
	}
	if err := os.MkdirAll(home, 0o700); err != nil {
		return "", fmt.Errorf("create provider home: %w", err)
	}
	path, err := filepath.EvalSymlinks(home)
	if err != nil {
		return "", fmt.Errorf("resolve provider home: %w", err)
	}
	source, err := filepath.EvalSymlinks(local)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return "", fmt.Errorf("resolve local provider home: %w", err)
	}
	if path == source || path == filepath.Clean(local) {
		return "", errors.New("provider home overlaps local configuration")
	}
	return path, nil
}

func prepareHome(path string, idle bool, prepare func(*os.Root, bool) error) error {
	root, err := os.OpenRoot(path)
	if err != nil {
		return fmt.Errorf("open provider home: %w", err)
	}
	return errors.Join(prepare(root, idle), root.Close())
}

// LocalDir resolves an injected source directory or the default under the system home.
func LocalDir(dir, base string) (string, error) {
	if dir == "" {
		user, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("resolve system home: %w", err)
		}
		dir = filepath.Join(user, base)
	}
	abs, err := filepath.Abs(dir)
	if err != nil {
		return "", fmt.Errorf("resolve local provider directory: %w", err)
	}
	return abs, nil
}

// ReadLocalFile reads a fixed file under a local configuration directory.
func ReadLocalFile(dir, name string) (data []byte, err error) {
	path, err := filepath.EvalSymlinks(filepath.Join(dir, name))
	if err != nil {
		return nil, fmt.Errorf("resolve local configuration file: %w", err)
	}
	root, err := os.OpenRoot(filepath.Dir(path))
	if err != nil {
		return nil, fmt.Errorf("open local configuration directory: %w", err)
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	data, err = root.ReadFile(filepath.Base(path))
	if err != nil {
		return nil, fmt.Errorf("read local configuration file %s: %w", name, err)
	}
	return data, nil
}

// WriteHomeFile atomically replaces a generated file inside the same home.
func WriteHomeFile(root *os.Root, name string, data []byte) (err error) {
	file, err := os.CreateTemp(root.Name(), ".batonai-*")
	if err != nil {
		return fmt.Errorf("stage %s: %w", name, err)
	}
	temp := filepath.Base(file.Name())
	defer func() {
		if err != nil {
			err = errors.Join(err, root.Remove(temp))
		}
	}()
	_, writeErr := file.Write(data)
	if err := errors.Join(writeErr, file.Close()); err != nil {
		return fmt.Errorf("write %s: %w", name, err)
	}
	if err := root.Rename(temp, name); err != nil {
		return fmt.Errorf("replace %s: %w", name, err)
	}
	return nil
}
