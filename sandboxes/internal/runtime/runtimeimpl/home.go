package runtimeimpl

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/user"
	"path/filepath"
	"strconv"
	"syscall"
)

// Directories under the sandbox home (§9.11.9). SandboxDir is root-only when the sandbox runs with
// a RunAs user; the others belong to that user.
const (
	SandboxDir    = "sandbox"
	daemonDir     = "daemon"
	agentHomeDir  = "home"
	workspacesDir = "workspaces"
)

// Owner is the unprivileged user that runs the executor and the agents it starts.
type Owner struct {
	Name string
	UID  uint32
	GID  uint32
}

// LookupOwner resolves the RunAs user name. Without a RunAs user there is no privilege split
// (local development) and PrepareHome is called with a nil owner.
func LookupOwner(name string) (*Owner, error) {
	if name == "" {
		return nil, errors.New("look up run-as user: name is empty")
	}
	u, err := user.Lookup(name)
	if err != nil {
		return nil, fmt.Errorf("look up run-as user %q: %w", name, err)
	}
	uid, err := strconv.ParseUint(u.Uid, 10, 32)
	if err != nil {
		return nil, fmt.Errorf("parse uid of %q: %w", name, err)
	}
	gid, err := strconv.ParseUint(u.Gid, 10, 32)
	if err != nil {
		return nil, fmt.Errorf("parse gid of %q: %w", name, err)
	}
	if uid == 0 {
		return nil, fmt.Errorf("run-as user %q must not be root", name)
	}
	return &Owner{Name: name, UID: uint32(uid), GID: uint32(gid)}, nil
}

// PrepareHome creates the sandbox home layout and, when owner is set, applies its ownership on
// every start (§9.11.9, §9.11.10):
//
//   - the volume root (parent of homeDir) and homeDir: root, 0755, so owner cannot rename or remove
//     the directories below;
//   - sandbox/ (disk_id, credentials, commands.db, logs): root, 0700, contents included; symlinks
//     found there are removed;
//   - daemon/ (the executor's data; the executor runs as owner): owner, 0700. A disk from when the
//     executor ran as root has a root-owned tree there, which is handed to owner once;
//   - home/, workspaces/: owner, 0750 (the directory itself; contents keep their owner).
//
// With owner set the process must be root. Without it the layout is created as the current user.
func PrepareHome(homeDir string, owner *Owner) error {
	if owner == nil {
		for _, sub := range []string{SandboxDir, daemonDir, agentHomeDir, workspacesDir} {
			if err := os.MkdirAll(filepath.Join(homeDir, sub), 0o700); err != nil {
				return fmt.Errorf("create sandbox directory %s: %w", sub, err)
			}
		}
		return nil
	}
	if os.Geteuid() != 0 {
		return errors.New("prepare sandbox home: BATONAI_SANDBOX_RUN_AS requires the sandbox program to run as root")
	}
	if parent := filepath.Dir(homeDir); parent != homeDir && parent != string(filepath.Separator) {
		if err := ownDir(parent, 0, 0, 0o755); err != nil {
			return err
		}
	}
	if err := ownDir(homeDir, 0, 0, 0o755); err != nil {
		return err
	}
	sandbox := filepath.Join(homeDir, SandboxDir)
	if err := ownDir(sandbox, 0, 0, 0o700); err != nil {
		return err
	}
	// A disk written before the privilege split has these files owned by the agent user.
	if err := chownTreeToRoot(sandbox); err != nil {
		return err
	}
	if err := prepareDaemonDir(filepath.Join(homeDir, daemonDir), owner); err != nil {
		return err
	}
	for _, sub := range []string{agentHomeDir, workspacesDir} {
		if err := ownDir(filepath.Join(homeDir, sub), int(owner.UID), int(owner.GID), 0o750); err != nil {
			return err
		}
	}
	return nil
}

// chownTreeToRoot gives dir and everything below it to root. Root-only trees never hold symlinks,
// so any found (planted by the agent user on an old disk) is removed rather than followed.
func chownTreeToRoot(dir string) (err error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return fmt.Errorf("open %s: %w", dir, err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil && err == nil {
			err = fmt.Errorf("close %s: %w", dir, closeErr)
		}
	}()
	if err := fs.WalkDir(root.FS(), ".", func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.Type()&fs.ModeSymlink != 0 {
			return root.Remove(path)
		}
		return root.Lchown(path, 0, 0)
	}); err != nil {
		return fmt.Errorf("take ownership of %s: %w", dir, err)
	}
	return nil
}

// prepareDaemonDir gives the executor's directory to owner. While the directory is still root's
// (a new disk, or one from when the executor ran as root) owner cannot have put anything in it, so
// its contents are handed over first and the directory last. Once owner has the directory, root
// never walks it again: owner could plant a hard link there to a file root must keep.
func prepareDaemonDir(dir string, owner *Owner) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create directory %s: %w", dir, err)
	}
	info, err := os.Lstat(dir)
	if err != nil {
		return fmt.Errorf("inspect %s: %w", dir, err)
	}
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok || !info.IsDir() {
		return fmt.Errorf("prepare %s: not a plain directory (mode %v)", dir, info.Mode().Type())
	}
	if stat.Uid == 0 {
		if err := chownTreeTo(dir, int(owner.UID), int(owner.GID)); err != nil {
			return err
		}
	}
	return ownDir(dir, int(owner.UID), int(owner.GID), 0o700)
}

// chownTreeTo gives everything below dir, not dir itself, to uid and gid. Links are changed, never
// followed; a file with more than one link is left alone.
func chownTreeTo(dir string, uid, gid int) (err error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return fmt.Errorf("open %s: %w", dir, err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil && err == nil {
			err = fmt.Errorf("close %s: %w", dir, closeErr)
		}
	}()
	if err := fs.WalkDir(root.FS(), ".", func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil || path == "." {
			return walkErr
		}
		info, err := entry.Info()
		if err != nil {
			return fmt.Errorf("inspect %s: %w", path, err)
		}
		if stat, ok := info.Sys().(*syscall.Stat_t); ok && entry.Type().IsRegular() && stat.Nlink > 1 {
			return nil
		}
		return root.Lchown(path, uid, gid)
	}); err != nil {
		return fmt.Errorf("hand %s to the executor user: %w", dir, err)
	}
	return nil
}

// ownDir creates path if needed and sets its owner and mode. It refuses a symlink or non-directory
// at path: a disk from before the privilege split (or one the agent user had sudo on) may hold a
// planted link, and following it would hand an arbitrary file to the agent user. Callers go from
// the volume root down, so once a parent is root-owned its entries can no longer be swapped.
func ownDir(path string, uid, gid int, mode fs.FileMode) error {
	if err := os.MkdirAll(path, mode); err != nil {
		return fmt.Errorf("create directory %s: %w", path, err)
	}
	info, err := os.Lstat(path)
	if err != nil {
		return fmt.Errorf("inspect %s: %w", path, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("prepare %s: not a plain directory (mode %v)", path, info.Mode().Type())
	}
	if err := os.Lchown(path, uid, gid); err != nil {
		return fmt.Errorf("chown %s: %w", path, err)
	}
	if err := os.Chmod(path, mode); err != nil {
		return fmt.Errorf("chmod %s: %w", path, err)
	}
	return nil
}
