// Package process holds the immutable snapshot of the running process.
package process

import "github.com/chovy-ai/batonai/server/internal/core/modules/info/contract"

// Process returns the snapshot captured at startup.
type Process struct{ snapshot contract.Snapshot }

var _ contract.Service = (*Process)(nil)

// New keeps snapshot as given.
func New(snapshot contract.Snapshot) *Process { return &Process{snapshot: snapshot} }

// Get returns the snapshot.
func (p *Process) Get() contract.Snapshot { return p.snapshot }
