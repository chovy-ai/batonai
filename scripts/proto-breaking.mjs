// Checks the public cloud server protos for breaking changes against PROTO_BASE (default HEAD).
// Internal protos (*_internal.proto) are excluded: callers and the service change together.
// Daemon, devtools and sandbox protocols ship with their binaries and are not checked here.
// Only domains that exist at the base are compared: a new domain cannot break anything, and
// deleting a whole domain directory is left to review.
// See docs/server-design.md §12 and §13.4.
import { execFileSync } from 'node:child_process';
import { internalProtoFiles, serverDomainDirs } from './proto/server-protos.mjs';

const ref = process.env.PROTO_BASE ?? 'HEAD';
execFileSync('git', ['rev-parse', '--verify', ref], { stdio: 'ignore' });
const atBase = new Set(
  execFileSync('git', ['ls-tree', '-d', '--name-only', `${ref}:proto/batonai`], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
    .map((name) => `batonai/${name}`),
);
const domains = serverDomainDirs().filter((dir) => atBase.has(dir));
if (domains.length === 0) {
  process.exit(0);
}
execFileSync(
  'buf',
  [
    'breaking',
    ...domains.flatMap((dir) => ['--path', dir]),
    ...internalProtoFiles().flatMap((file) => ['--exclude-path', file]),
    '--against',
    `../.git#ref=${ref},subdir=proto`,
  ],
  { cwd: 'proto', stdio: 'inherit' },
);
