import { readFileSync } from 'node:fs';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}

const go = read('../../shared/handshake/handshake.go');
const constants = [...go.matchAll(/^\s*[A-Z]\w*\s+Reason\s*=\s*"([a-z_]+)"/gm)].map(
  ([, value]) => value,
);

const architecture = read('../../docs/architecture.md');
const start = architecture.indexOf('**握手和退出**');
const end = architecture.indexOf('**`daemon.json`', start);
const table = architecture.slice(start, end);
const documented = [...table.matchAll(/^\s*\|\s*`([a-z_]+)`\s*\|/gm)].map(([, value]) => value);

function check(label, values) {
  const actual = new Set(values);
  const expected = new Set(constants);
  const missing = constants.filter((value) => !actual.has(value));
  const extra = values.filter((value) => !expected.has(value));
  if (!expected.size || expected.size !== constants.length || actual.size !== values.length) {
    console.error(`Fatal reasons in Go and ${label} must be nonempty, unique sets.`);
    process.exitCode = 1;
  } else if (missing.length || extra.length) {
    console.error(`Fatal reasons in ${label} differ from shared/handshake.`, { missing, extra });
    process.exitCode = 1;
  }
}

check('the architecture table', documented);

const handshake = read(
  '../../frontend/apps/desktop/src/main/services/daemon-process/internal/handshake.ts',
);
const hintsStart = handshake.indexOf('const FATAL_HINTS');
const hintsEnd = handshake.indexOf(']);', hintsStart);
const hints = handshake.slice(hintsStart, hintsEnd);
const hinted = [...hints.matchAll(/\[\s*'([a-z_]+)'\s*,/g)].map(([, value]) => value);
check('the desktop fatal hints', hinted);
