//go:build darwin

package home

import (
	"fmt"

	"golang.org/x/sys/unix"
)

// IsLocal reports whether the home resides on an OS-reported local filesystem.
func (p Paths) IsLocal() (bool, error) {
	var stat unix.Statfs_t
	if err := unix.Statfs(p.Root, &stat); err != nil {
		return false, fmt.Errorf("inspect daemon filesystem: %w", err)
	}
	return stat.Flags&unix.MNT_LOCAL != 0, nil
}
