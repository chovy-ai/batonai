// Scaffolds a business module in a cloud server service: `make new-server-module SERVICE=core NAME=memory`.
// Creates contract/, module.go and internal/{biz,data}/, and registers the module in the service's
// dependencies.yaml. The composition root wires the module when its first entry uses it (wire
// rejects unused providers). See docs/server-design.md §6.2 and §13.4.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [, , service, name] = process.argv;
const goName = /^[a-z][a-z0-9]*$/;
if (!goName.test(service ?? '') || !goName.test(name ?? '')) {
  throw new Error('Use make new-server-module SERVICE=<service> NAME=<lowercase Go package>');
}
const serviceDir = `server/internal/${service}`;
if (!existsSync(serviceDir)) {
  throw new Error(`Service ${serviceDir} does not exist`);
}
const dir = `${serviceDir}/modules/${name}`;
if (existsSync(dir)) {
  throw new Error(`Module already exists at ${dir}`);
}
const pkg = `github.com/chovy-ai/batonai/${dir}`;

const files = {
  [`${dir}/contract/${name}.go`]: `// Package contract defines the ${name} module.
package contract

// Service is the ${name} module's contract. Document each method's inputs and outputs, errors,
// concurrency and side effects; define business codes here after registering a prefix in shared/errs.
type Service interface{}
`,
  [`${dir}/internal/biz/${name}/${name}.go`]: `// Package ${name} holds the ${name} business rules.
package ${name}

import "${pkg}/contract"

// Manager implements the ${name} contract.
type Manager struct{}

var _ contract.Service = (*Manager)(nil)

// New returns the manager.
func New() *Manager { return &Manager{} }
`,
  [`${dir}/internal/biz/${name}/${name}_test.go`]: `package ${name}_test

import (
	"testing"

	biz${name} "${pkg}/internal/biz/${name}"
)

func TestNew(t *testing.T) {
	t.Parallel()
	if biz${name}.New() == nil {
		t.Fatal("New() = nil")
	}
}
`,
  [`${dir}/internal/data/data.go`]: `// Package data implements the ${name} module's persistence and adapters for the interfaces biz defines.
package data
`,
  [`${dir}/module.go`]: `// Package ${name} assembles the ${name} module. Only the composition root imports it.
package ${name}

import (
	"github.com/goforj/wire"

	"${pkg}/contract"
	biz${name} "${pkg}/internal/biz/${name}"
)

// New returns the module's contract. It starts no background work.
func New() contract.Service { return biz${name}.New() }

// ProviderSet supplies the module to wire.
var ProviderSet = wire.NewSet(New)
`,
};

for (const [file, content] of Object.entries(files)) {
  mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  writeFileSync(file, content);
}
const manifest = `${serviceDir}/dependencies.yaml`;
const current = existsSync(manifest) ? readFileSync(manifest, 'utf8') : '';
appendFileSync(manifest, `${current === '' || current.endsWith('\n') ? '' : '\n'}${name}:\n`);
execFileSync('go', ['build', `./internal/${service}/modules/${name}/...`], {
  cwd: 'server',
  stdio: 'inherit',
});
console.log(
  `Created ${dir}. Next: add contract methods, then wire ${name}.ProviderSet in server/cmd/${service} from the entry that uses it.`,
);
