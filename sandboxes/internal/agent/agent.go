// Package agent defines the agent sandbox kind contract and error codes.
package agent

import "github.com/chovy-ai/batonai/shared/errs"

// KindName is the sandbox kind identifier for cloud agent sandboxes (§9.11.1).
const KindName = "agent"

// ErrDaemonUnavailable indicates the local daemon is not running or unreachable during proxy calls (§9.11.11).
var ErrDaemonUnavailable = errs.New(401001, "daemon_unavailable", "daemon is unavailable")
