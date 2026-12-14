import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const dir = '.tools/di-benchmark';
mkdirSync(dir, { recursive: true });
const lines = [
  "import { createServiceId, ServiceRegistry } from '../../frontend/packages/bedrock/src/di/index.common';",
];
for (let i = 0; i < 200; i++) {
  lines.push(`interface S${i} { readonly _serviceBrand: undefined; readonly index: ${i} }`);
  lines.push(`const I${i} = createServiceId<S${i}>()('service${i}');`);
  lines.push(
    `class C${i} implements S${i} { declare readonly _serviceBrand: undefined; readonly index = ${i}; static readonly deps = [${i ? `I${i - 1}` : ''}] as const; ${i ? `constructor(readonly dependency: S${i - 1}) {}` : ''} }`,
  );
}
lines.push(
  `const registry = new ServiceRegistry()${Array.from({ length: 200 }, (_, i) => `.register(I${i}, C${i})`).join('')}; void registry;`,
);
writeFileSync(`${dir}/benchmark.ts`, lines.join('\n'));
writeFileSync(
  `${dir}/tsconfig.json`,
  JSON.stringify({
    extends: '../../frontend/packages/bedrock/tsconfig.json',
    include: ['benchmark.ts'],
  }),
);
const start = performance.now();
execFileSync('pnpm', ['exec', 'tsc', '--noEmit', '-p', `${dir}/tsconfig.json`], {
  stdio: 'inherit',
});
console.log(
  `200-service chain typecheck: ${(performance.now() - start).toFixed(0)} ms (including pnpm startup).`,
);
