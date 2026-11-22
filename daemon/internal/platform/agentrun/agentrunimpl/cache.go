// Package agentrunimpl is the Agent provider (§9.3) backed by agent adapters.
package agentrunimpl

import (
	"context"
	"fmt"
	"os"
	"slices"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

// unavailableRetry is how long a failed or unavailable probe is reused before trying again.
const unavailableRetry = 30 * time.Second

// runtimeCache keeps each kind's probe and model list. A probe is reused while its executable
// is unchanged on disk (same path, size and modification time); a CLI upgrade or removal
// probes again, and the model list is fetched again whenever the runtime changes.
type runtimeCache struct {
	clock clock.Clock
	mu    sync.Mutex
	kinds map[agentrun.Provider]*kindCache
}

type kindCache struct {
	accountMu sync.Mutex
	accounts  map[string]agentrun.AccountUsage
	fetch     sync.Mutex // one probe or model fetch at a time per kind
	runtime   *agentrun.Runtime
	stamp     fileStamp
	probedAt  time.Time
	models    []agentrun.Model
	modelsOf  agentrun.Runtime
}

type fileStamp struct {
	size int64
	mod  time.Time
}

func newRuntimeCache(clk clock.Clock) *runtimeCache {
	return &runtimeCache{clock: clk, kinds: make(map[agentrun.Provider]*kindCache)}
}

func (c *runtimeCache) entry(kind agentrun.Provider) *kindCache {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.kinds[kind]
	if !ok {
		e = &kindCache{}
		c.kinds[kind] = e
	}
	return e
}

func (c *runtimeCache) probe(ctx context.Context, kind agentrun.Provider, a adapter.Adapter) (agentrun.Runtime, error) {
	e := c.entry(kind)
	e.fetch.Lock()
	defer e.fetch.Unlock()
	if e.runtime != nil && c.fresh(e) {
		return *e.runtime, nil
	}
	rt, err := a.Probe(ctx)
	if err != nil {
		e.runtime = nil
		return agentrun.Runtime{}, fmt.Errorf("probe runtime: %w", err)
	}
	e.runtime, e.stamp, e.probedAt = &rt, stampOf(rt.Path), c.clock.Now()
	return rt, nil
}

// fresh reports whether the cached probe still describes the executable on disk.
func (c *runtimeCache) fresh(e *kindCache) bool {
	if !e.runtime.Available || e.runtime.Path == "" {
		return c.clock.Now().Sub(e.probedAt) < unavailableRetry
	}
	return stampOf(e.runtime.Path) == e.stamp
}

func (c *runtimeCache) models(ctx context.Context, kind agentrun.Provider, a adapter.Adapter, rt agentrun.Runtime) ([]agentrun.Model, error) {
	e := c.entry(kind)
	e.fetch.Lock()
	defer e.fetch.Unlock()
	if e.models != nil && e.modelsOf == rt {
		return slices.Clone(e.models), nil
	}
	models, err := a.Models(ctx)
	if err != nil {
		return nil, fmt.Errorf("fetch models: %w", err)
	}
	e.models, e.modelsOf = slices.Clone(models), rt
	return models, nil
}

// validate rejects a model or effort that the cached model list does not offer. Nothing is
// checked before the list was fetched, so opening a session never waits for a probe.
func (c *runtimeCache) validate(spec *agentrun.Spec) error {
	if spec.Model == "" && spec.ReasoningEffort == "" {
		return nil
	}
	e := c.entry(spec.Provider)
	e.fetch.Lock()
	models := e.models
	e.fetch.Unlock()
	if models == nil {
		return nil
	}
	model, ok := findModel(models, spec.Model)
	if !ok {
		return fmt.Errorf("%w: unknown model %q", agentrun.ErrInvalid, spec.Model)
	}
	if spec.ReasoningEffort == "" || len(model.ReasoningEfforts) == 0 {
		return nil
	}
	if !slices.ContainsFunc(model.ReasoningEfforts, func(e agentrun.ReasoningEffort) bool { return e.ID == spec.ReasoningEffort }) {
		return fmt.Errorf("%w: model %q has no effort %q", agentrun.ErrInvalid, model.ID, spec.ReasoningEffort)
	}
	return nil
}

func findModel(models []agentrun.Model, id string) (agentrun.Model, bool) {
	for i := range models {
		m := &models[i]
		if m.ID == id || (id == "" && m.Default) {
			return *m, true
		}
	}
	if id == "" && len(models) > 0 {
		return models[0], true
	}
	return agentrun.Model{}, false
}

func stampOf(path string) fileStamp {
	if path == "" {
		return fileStamp{}
	}
	info, err := os.Stat(path)
	if err != nil {
		return fileStamp{size: -1} // differs from any cached stamp, so the next call probes again
	}
	return fileStamp{size: info.Size(), mod: info.ModTime()}
}
