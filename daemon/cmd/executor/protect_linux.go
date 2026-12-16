//go:build linux

package main

import (
	"fmt"

	"golang.org/x/sys/unix"
)

// protectProcess marks the process non-dumpable. In a cloud sandbox the executor and its
// supervisor run as the agent user, so without this any process of that user (a prompt-injected
// agent's shell, say) could ptrace them, or read /proc/<pid>/fd and /proc/<pid>/environ, and take
// the connection to the sandbox program or the token. Non-dumpable /proc entries belong to root and
// ptrace needs CAP_SYS_PTRACE (architecture §9.11.10). Children are unaffected: exec resets the
// flag, so provider CLIs keep normal core dumps and debugging.
func protectProcess() error {
	if err := unix.Prctl(unix.PR_SET_DUMPABLE, 0, 0, 0, 0); err != nil {
		return fmt.Errorf("clear dumpable flag: %w", err)
	}
	return nil
}
