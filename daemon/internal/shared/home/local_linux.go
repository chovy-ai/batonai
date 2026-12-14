//go:build linux

package home

import (
	"fmt"

	"golang.org/x/sys/unix"
)

// Known network filesystem magic values from Linux statfs(2).
const (
	fsMagicAFS    int64 = 0x5346414f
	fsMagicCeph   int64 = 0x00c36400
	fsMagicCIFS   int64 = 0xff534d42
	fsMagicLustre int64 = 0x0bd00bd0
	fsMagicNFS    int64 = 0x6969
	fsMagicSMB    int64 = 0x517b
	fsMagicSMB2   int64 = 0xfe534d42
)

// IsLocal reports whether the home resides on a non-network Linux filesystem.
// Container overlay, tmpfs, and gVisor gofer/9p mounts are treated as local.
func (p Paths) IsLocal() (bool, error) {
	var stat unix.Statfs_t
	if err := unix.Statfs(p.Root, &stat); err != nil {
		return false, fmt.Errorf("inspect daemon filesystem: %w", err)
	}
	return isLocalFSType(int64(stat.Type)), nil
}

func isLocalFSType(fsType int64) bool {
	switch fsType {
	case fsMagicAFS, fsMagicCeph, fsMagicCIFS, fsMagicLustre, fsMagicNFS, fsMagicSMB, fsMagicSMB2:
		return false
	default:
		return true
	}
}
