import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const [, , layer, name] = process.argv;
if (!['module', 'infra'].includes(layer) || !/^[a-z][a-z0-9]*$/.test(name ?? '')) {
  throw new Error('Use make new-module LAYER=<module|infra> NAME=<lowercase Go package>');
}

const namespace = 'github.com/chovy-ai/batonai/daemon/internal';
const dir =
  layer === 'module' ? `daemon/internal/modules/${name}` : `daemon/internal/infra/${name}`;
if (existsSync(dir)) {
  throw new Error(`Module already exists at ${dir}`);
}

const composition = 'daemon/cmd/daemon/composition.go';
const wire = 'daemon/cmd/daemon/wire.go';
const previous = new Map(
  [composition, wire, 'daemon/cmd/daemon/wire_gen.go', 'AGENTS.md'].map((file) => [
    file,
    readFileSync(file, 'utf8'),
  ]),
);

function insert(text, marker, content) {
  if (text.split(marker).length !== 2) {
    throw new Error(`Expected one marker ${marker}`);
  }
  return text.replace(marker, `${content}${marker}`);
}

function scaffoldBusinessModule() {
  const pkgImport = `${namespace}/modules/${name}`;
  const contractImport = `${pkgImport}/contract`;
  const alias = `mod${name}`;

  let wiring = insert(previous.get(wire), '\t// new-module:imports', `\t${alias} "${pkgImport}"\n`);
  wiring = insert(wiring, '\t\t// new-module:providers', `\t\t${alias}.New,\n`);
  let units = insert(
    previous.get(composition),
    '\t// new-module:imports',
    `\t${alias} "${pkgImport}"\n`,
  );
  units = insert(units, '\t// new-module:parameters', `\t${alias}Mod *${alias}.Module,\n`);
  units = insert(units, '\t\t// new-module:units', `\t\t${alias}Mod.Unit,\n`);

  const contractFile = `// Package contract defines the ${name} module contract.
package contract

import "context"

// Service reports whether the caller can proceed. Check has no side effects.
//
//go:generate go tool mockgen -destination=${name}test/mock.go -package=${name}test ${contractImport} Service
type Service interface {
	Check(context.Context) error
}
`;

  const bizFile = `// Package ${name} implements the ${name} domain logic.
package ${name}

import (
	"context"
	"fmt"
)

// Manager owns ${name} domain operations.
type Manager struct{}

// New constructs a ${name} domain manager.
func New() *Manager { return &Manager{} }

// Check returns cancellation if the caller has stopped waiting.
func (*Manager) Check(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("check ${name} module: %w", err)
	}
	return nil
}
`;

  const bizTestFile = `package ${name}_test

import (
	"context"
	"testing"

	biz${name} "${pkgImport}/internal/biz/${name}"
)

func TestManagerCheck(t *testing.T) {
	t.Parallel()
	mgr := biz${name}.New()
	if err := mgr.Check(t.Context()); err != nil {
		t.Fatalf("Check(active): %v", err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := mgr.Check(ctx); err == nil {
		t.Fatal("Check(canceled) = nil, want error")
	}
}
`;

  const dataFile = `// Package data implements persistence and infrastructure adapters for ${name}.
package data
`;

  const serviceFile = `// Package service adapts transport calls for the ${name} module.
package service

import (
	"context"

	"${contractImport}"
	biz${name} "${pkgImport}/internal/biz/${name}"
)

// Service exposes the ${name} module contract backed by domain objects.
type Service struct {
	manager *biz${name}.Manager
}

var _ contract.Service = (*Service)(nil)

// NewService constructs the ${name} service adapter.
func NewService(manager *biz${name}.Manager) *Service {
	return &Service{manager: manager}
}

// Check delegates health checking to the ${name} domain manager.
func (s *Service) Check(ctx context.Context) error {
	return s.manager.Check(ctx)
}
`;

  const moduleFile = `// Package ${name} self-assembles the ${name} business module.
package ${name}

import (
	"context"

	"${contractImport}"
	biz${name} "${pkgImport}/internal/biz/${name}"
	"${pkgImport}/internal/service"
	"${namespace}/shared/lifecycle"
)

// Module exposes the ${name} module's contract surface and lifecycle unit to the composition root.
type Module struct {
	Service contract.Service
	Unit    lifecycle.Unit
}

type starter struct {
	svc contract.Service
}

var _ lifecycle.Starter = (*starter)(nil)

func (s *starter) Starting(ctx context.Context) error {
	return s.svc.Check(ctx)
}

// New assembles the ${name} module's biz and service layers.
func New() *Module {
	mgr := biz${name}.New()
	svc := service.NewService(mgr)
	return &Module{
		Service: svc,
		Unit:    lifecycle.Unit{Name: "modules/${name}", Service: &starter{svc: svc}},
	}
}
`;

  mkdirSync(`${dir}/contract`, { recursive: true });
  mkdirSync(`${dir}/internal/biz/${name}`, { recursive: true });
  mkdirSync(`${dir}/internal/data`, { recursive: true });
  mkdirSync(`${dir}/internal/service`, { recursive: true });
  writeFileSync(`${dir}/contract/${name}.go`, contractFile);
  writeFileSync(`${dir}/internal/biz/${name}/${name}.go`, bizFile);
  writeFileSync(`${dir}/internal/biz/${name}/${name}_test.go`, bizTestFile);
  writeFileSync(`${dir}/internal/data/data.go`, dataFile);
  writeFileSync(`${dir}/internal/service/${name}_service.go`, serviceFile);
  writeFileSync(`${dir}/module.go`, moduleFile);
  writeFileSync(wire, wiring);
  writeFileSync(composition, units);
}

function scaffoldInfraCapability() {
  const binding = `infra${name}impl`;
  const contract = `${namespace}/infra/${name}`;
  const imports = `\t${binding} "${contract}/${name}impl"\n`;

  let wiring = insert(previous.get(wire), '\t// new-module:imports', imports);
  wiring = insert(wiring, '\t\t// new-module:providers', `\t\t${binding}.ProviderSet,\n`);
  let units = insert(previous.get(composition), '\t// new-module:imports', imports);
  units = insert(units, '\t// new-module:parameters', `\tinfra${name} *${binding}.Service,\n`);
  units = insert(
    units,
    '\t\t// new-module:units',
    `\t\t{Name: "infra/${name}", Service: infra${name}},\n`,
  );

  const contractFile = `// Package ${name} defines the ${name} infrastructure capability.
package ${name}

import "context"

// Service reports whether the caller can proceed. Check has no side effects.
//
//go:generate go tool mockgen -destination=${name}test/mock.go -package=${name}test ${contract} Service
type Service interface {
	Check(context.Context) error
}
`;

  const implementationFile = `// Package ${name}impl implements the ${name} infrastructure capability.
package ${name}impl

import (
	"context"
	"fmt"

	"github.com/goforj/wire"

	"${contract}"
	"${namespace}/shared/lifecycle"
)

// Service is the default ${name} implementation.
type Service struct{}

var (
	_ ${name}.Service    = (*Service)(nil)
	_ lifecycle.Starter = (*Service)(nil)
)

// ProviderSet binds the capability contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(${name}.Service), new(*Service)))

// New assembles the capability without starting any work.
func New() *Service { return &Service{} }

// Starting checks the capability during lifecycle startup.
func (s *Service) Starting(ctx context.Context) error { return s.Check(ctx) }

// Check returns cancellation, if the caller has stopped waiting.
func (*Service) Check(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("check ${name} infra: %w", err)
	}
	return nil
}
`;

  mkdirSync(`${dir}/${name}impl`, { recursive: true });
  writeFileSync(`${dir}/${name}.go`, contractFile);
  writeFileSync(`${dir}/${name}impl/service.go`, implementationFile);
  writeFileSync(wire, wiring);
  writeFileSync(composition, units);
}

try {
  if (layer === 'module') {
    scaffoldBusinessModule();
  } else {
    scaffoldInfraCapability();
  }
  execFileSync('go', ['generate', `./${dir}/...`], { stdio: 'inherit' });
  execFileSync('make', ['fmt', 'wire', 'gen-index'], { stdio: 'inherit' });
} catch (error) {
  for (const [file, text] of previous) {
    writeFileSync(file, text);
  }
  rmSync(dir, { recursive: true, force: true });
  throw error;
}
