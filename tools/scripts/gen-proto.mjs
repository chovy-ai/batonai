// Generates all protobuf code (docs/server-design.md §13.4). Run through `make gen`.
//   1. buf lint
//   2. Connect Go for the daemon, devtools and sandbox protocols → shared/gen
//   3. Kitex for cloud server domains → server/gen/kitex_gen (standard protobuf messages)
//   4. protoc-gen-batonai-http gateway forwarding → server/gen/gateway
//   5. protobuf-es TypeScript messages → packages/proto/src (internal protos excluded)
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { delimiter, resolve } from 'node:path';
import { internalProtoFiles, serverDomainDirs, serverProtoFiles } from './proto/server-protos.mjs';

// buf and protoc-gen-es are pinned dev dependencies in package.json.
process.env.PATH = `${resolve('node_modules/.bin')}${delimiter}${process.env.PATH}`;
const run = (command, args, options = {}) =>
  execFileSync(command, args, { stdio: 'inherit', ...options });

// protoc writes its version into every Kitex-generated file, so all machines must use the same one.
// Keep in sync with .github/workflows/go.yml.
const PROTOC_VERSION = '37.0';
const protoc = execFileSync('protoc', ['--version'], { encoding: 'utf8' }).trim();
if (protoc !== `libprotoc ${PROTOC_VERSION}`) {
  throw new Error(
    `make gen needs protoc ${PROTOC_VERSION}, found "${protoc}"; install it from https://github.com/protocolbuffers/protobuf/releases/tag/v${PROTOC_VERSION}`,
  );
}

run('buf', ['lint'], { cwd: 'proto' });
run('buf', ['generate'], { cwd: 'proto' });

// Kitex derives output paths from the working directory, so it runs inside server/gen and writes
// kitex_gen there. Protoc mode emits protoc-gen-go messages that protojson can encode.
const kitex = resolve('.tools/bin/kitex');
run('go', ['build', '-C', 'server', '-o', kitex, 'github.com/cloudwego/kitex/tool/cmd/kitex']);
rmSync('server/gen', { recursive: true, force: true });
mkdirSync('server/gen', { recursive: true });
for (const file of serverProtoFiles()) {
  run(
    kitex,
    ['-module', 'github.com/chovy-ai/batonai/server', '-I', '../../proto', `../../proto/${file}`],
    { cwd: 'server/gen', env: { ...process.env, KITEX_TOOL_USE_PROTOC: '1' } },
  );
}

const domains = serverDomainDirs().flatMap((dir) => ['--path', dir]);
if (domains.length > 0) {
  run('buf', ['generate', '--template', 'buf.gen.server.yaml', ...domains], { cwd: 'proto' });
}
const internal = internalProtoFiles().flatMap((file) => ['--exclude-path', file]);
run(
  'buf',
  [
    'generate',
    '--template',
    'buf.gen.ts.yaml',
    '--path',
    'batonai/daemon',
    ...domains,
    ...internal,
  ],
  { cwd: 'proto' },
);
