import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const [, , layer, name] = process.argv;
if (!['biz', 'platform'].includes(layer) || !/^[a-z][a-z0-9]*$/.test(name ?? '')) {
  throw new Error('Use make new-module LAYER=<biz|platform> NAME=<lowercase Go package>');
}
const dir = `daemon/internal/${layer}/${name}`;
if (existsSync(dir)) {
  throw new Error(`Module already exists at ${dir}`);
}
const namespace = 'github.com/chovy-ai/batonai/daemon/internal';
const binding = `${layer}${name}impl`;
const contract = `${namespace}/${layer}/${name}`;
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

const imports = `\t${binding} "${contract}/${name}impl"\n`;
let wiring = insert(previous.get(wire), '\t// new-module:imports', imports);
wiring = insert(wiring, '\t\t// new-module:providers', `\t\t${binding}.ProviderSet,\n`);
let units = insert(previous.get(composition), '\t// new-module:imports', imports);
units = insert(units, '\t// new-module:parameters', `\t${layer}${name} *${binding}.Service,\n`);
units = insert(
  units,
  '\t\t// new-module:units',
  `\t\t{Name: "${layer}/${name}", Service: ${layer}${name}},\n`,
);

const contractFile = `// Package ${name} defines the ${name} module.
package ${name}

import "context"

// Service reports whether the caller can proceed. Check has no side effects.
//
//go:generate go tool mockgen -destination=${name}test/mock.go -package=${name}test ${contract} Service
type Service interface {
	Check(context.Context) error
}
`;

const implementationFile = `// Package ${name}impl implements the ${name} module.
package ${name}impl

import (
	"context"
	"fmt"

	"github.com/goforj/wire"

	"${namespace}/infra/lifecycle"
	"${contract}"
)

// Service is the default ${name} implementation.
type Service struct{}

var (
	_ ${name}.Service = (*Service)(nil)
	_ lifecycle.Starter = (*Service)(nil)
)

// ProviderSet binds the module contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(${name}.Service), new(*Service)))

// New assembles the module without starting any work.
func New() *Service { return &Service{} }

// Starting checks the module during lifecycle startup.
func (s *Service) Starting(ctx context.Context) error { return s.Check(ctx) }

// Check returns cancellation, if the caller has stopped waiting.
func (*Service) Check(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("check ${name} module: %w", err)
	}
	return nil
}
`;

mkdirSync(`${dir}/${name}impl`, { recursive: true });
try {
  writeFileSync(`${dir}/${name}.go`, contractFile);
  writeFileSync(`${dir}/${name}impl/service.go`, implementationFile);
  writeFileSync(wire, wiring);
  writeFileSync(composition, units);
  execFileSync('go', ['generate', `./${dir}/...`], { stdio: 'inherit' });
  execFileSync('make', ['fmt', 'wire', 'gen-index'], { stdio: 'inherit' });
} catch (error) {
  for (const [file, text] of previous) {
    writeFileSync(file, text);
  }
  rmSync(dir, { recursive: true, force: true });
  throw error;
}
