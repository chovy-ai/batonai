//go:build dev

// Package agentimpl implements the development-only scripted provider.
package agentimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

// Source provides the scenario file relative to an isolated home.
type Source interface{ Scenario() (home, file string) }

// Scripted replays a scenario file without starting an external agent.
type Scripted struct{ source Source }

var _ agent.Provider = (*Scripted)(nil)

// ProviderSet binds the scripted provider.
var ProviderSet = wire.NewSet(New, wire.Bind(new(agent.Provider), new(*Scripted)))

// New constructs a provider for a single scenario.
func New(source Source) *Scripted { return &Scripted{source: source} }

// Run delivers the scripted sequence to this invocation's sink.
func (p *Scripted) Run(ctx context.Context, sink agent.Sink) error {
	home, file := p.source.Scenario()
	if file == "" || !filepath.IsLocal(file) {
		return errors.New("scenario must be a relative file inside the daemon home")
	}
	root, err := os.OpenRoot(home)
	if err != nil {
		return fmt.Errorf("open scenario home: %w", err)
	}
	data, readErr := root.ReadFile(file)
	if err := errors.Join(readErr, root.Close()); err != nil {
		return fmt.Errorf("read dev scenario: %w", err)
	}
	var events []agent.Event
	if err := json.Unmarshal(data, &events); err != nil {
		return fmt.Errorf("decode dev scenario: %w", err)
	}
	for _, event := range events {
		if err := ctx.Err(); err != nil {
			return fmt.Errorf("cancel dev scenario: %w", err)
		}
		if err := sink.Receive(ctx, event); err != nil {
			return fmt.Errorf("deliver dev scenario event: %w", err)
		}
	}
	return nil
}
