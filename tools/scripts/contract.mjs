import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DOMAIN_GUIDES = [
  { domain: 'daemon', file: 'daemon/AGENTS.md' },
  { domain: 'frontend', file: 'frontend/AGENTS.md' },
  { domain: 'server', file: 'server/AGENTS.md' },
  { domain: 'sandboxes', file: 'sandboxes/AGENTS.md' },
];

const START_MARKER = '<!-- module-index:start -->';
const END_MARKER = '<!-- module-index:end -->';

function isContractFile(name) {
  return (
    (name.endsWith('.go') && !name.endsWith('_test.go')) ||
    name.endsWith('.interface.ts') ||
    name.endsWith('.md')
  );
}

function parseGuideRows(domain, text) {
  const start = text.indexOf(START_MARKER);
  const end = text.indexOf(END_MARKER);
  if (start < 0 || end <= start) {
    return [];
  }
  const rows = [];
  for (const raw of text.slice(start + START_MARKER.length, end).split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('|') || line.startsWith('| Module') || line.startsWith('| ---')) {
      continue;
    }
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cols.length >= 4) {
      const [name, contractPath, implPath, responsibility] = cols;
      rows.push({ domain, name, contractPath, implPath, responsibility });
    }
  }
  return rows;
}

function parseModuleIndex(root = process.cwd()) {
  const entries = [];
  for (const { domain, file } of DOMAIN_GUIDES) {
    const abs = join(root, file);
    if (!existsSync(abs)) {
      continue;
    }
    entries.push(...parseGuideRows(domain, readFileSync(abs, 'utf8')));
  }
  return entries;
}

function listDirFiles(relDir, root, predicate) {
  const absDir = join(root, relDir);
  if (!existsSync(absDir)) {
    return [];
  }
  const out = [];
  for (const name of readdirSync(absDir).sort()) {
    if (statSync(join(absDir, name)).isFile() && predicate(name)) {
      out.push(`${relDir}/${name}`);
    }
  }
  return out;
}

function resolveContractFiles(entry, root = process.cwd()) {
  const rel = entry.contractPath.replace(/\/+$/, '');
  const abs = join(root, rel);
  if (!existsSync(abs)) {
    return [];
  }
  if (statSync(abs).isDirectory()) {
    return listDirFiles(rel, root, isContractFile);
  }
  const siblings = listDirFiles(
    dirname(rel),
    root,
    (name) => name.endsWith('.md') || name.endsWith('.interface.ts'),
  ).filter((candidate) => candidate !== rel);
  return [rel, ...siblings];
}

function collectProtoFiles(root = process.cwd()) {
  const protoRoot = join(root, 'proto');
  if (!existsSync(protoRoot)) {
    return [];
  }
  const out = [];
  const walk = (absDir, relDir) => {
    const dirEntries = readdirSync(absDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of dirEntries) {
      const nextAbs = join(absDir, entry.name);
      const nextRel = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(nextAbs, nextRel);
      } else if (entry.name.endsWith('.proto')) {
        out.push(nextRel);
      }
    }
  };
  walk(protoRoot, 'proto');
  return out;
}

function normalizeQuery(text) {
  return text.toLowerCase().replace(/^i(?=[a-z])/, '');
}

function findMatches(entries, query) {
  const q = query.trim();
  const qLower = q.toLowerCase();

  const exact = entries.filter((e) => e.name.toLowerCase() === qLower);
  if (exact.length > 0) {
    return exact;
  }

  const byLastSegment = entries.filter((e) => {
    const seg = e.name.split('/').at(-1)?.toLowerCase() ?? '';
    const pathSeg = e.contractPath.replace(/\/+$/, '').toLowerCase();
    return (
      seg === qLower || pathSeg.includes(`/${qLower}/contract`) || pathSeg.endsWith(`/${qLower}.go`)
    );
  });
  if (byLastSegment.length > 0) {
    return byLastSegment;
  }

  const normQ = normalizeQuery(q).replace(/[-_]/g, '');
  const byNorm = entries.filter((e) => {
    const normName = normalizeQuery(e.name.split('/').at(-1) ?? '').replace(/[-_]/g, '');
    return normName === normQ || normName === `${normQ}service`;
  });
  if (byNorm.length > 0) {
    return byNorm;
  }

  return entries.filter(
    (e) => e.name.toLowerCase().includes(qLower) || e.contractPath.toLowerCase().includes(qLower),
  );
}

function cmdList(entries, filter) {
  const q = (filter ?? '').trim().toLowerCase();
  const filtered = q
    ? entries.filter(
        (e) =>
          e.domain === q ||
          e.name.toLowerCase().includes(q) ||
          e.contractPath.toLowerCase().includes(q) ||
          e.responsibility.toLowerCase().includes(q),
      )
    : entries;

  if (filtered.length === 0) {
    console.error(`No indexed modules match "${filter}".`);
    process.exitCode = 1;
    return;
  }

  for (const e of filtered) {
    console.log(`${e.name}\t${e.contractPath}\t${e.responsibility}`);
  }
}

function cmdRead(entries, query, root = process.cwd()) {
  if (!query?.trim()) {
    console.error('Usage: node tools/scripts/contract.mjs read <module>');
    process.exitCode = 1;
    return;
  }
  const matches = findMatches(entries, query);
  if (matches.length === 0) {
    console.error(`No indexed module matches "${query}". Run "make contract" to list modules.`);
    process.exitCode = 1;
    return;
  }
  if (matches.length > 1) {
    console.error(`Multiple modules match "${query}". Pass an exact module name:`);
    for (const m of matches) {
      console.error(`  ${m.name}  (${m.contractPath})`);
    }
    process.exitCode = 1;
    return;
  }

  const entry = matches[0];
  const files = resolveContractFiles(entry, root);
  if (files.length === 0) {
    console.error(`No contract files found for ${entry.name} (${entry.contractPath}).`);
    process.exitCode = 1;
    return;
  }

  console.log(`# ${entry.name}`);
  console.log(`# Contract files (${files.length}): ${files.join(', ')}`);
  console.log(`# Implementation (open only when modifying or debugging): ${entry.implPath}`);
  for (const rel of files) {
    const content = readFileSync(join(root, rel), 'utf8');
    console.log(`\n===== ${rel} =====`);
    process.stdout.write(content);
    if (!content.endsWith('\n')) {
      console.log('');
    }
  }
}

function parseSearchArgs(args) {
  let domain = null;
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--domain' && i + 1 < args.length) {
      domain = args[++i];
    } else if (args[i].startsWith('--domain=')) {
      domain = args[i].slice('--domain='.length);
    } else {
      positional.push(args[i]);
    }
  }
  return { domain, pattern: positional.join(' ').trim() };
}

function collectSearchFiles(entries, domain, root) {
  if (domain === 'proto') {
    return collectProtoFiles(root).sort();
  }
  const fileSet = new Set();
  const scopedEntries = domain ? entries.filter((e) => e.domain === domain) : entries;
  for (const e of scopedEntries) {
    for (const f of resolveContractFiles(e, root)) {
      fileSet.add(f);
    }
  }
  if (!domain) {
    for (const f of collectProtoFiles(root)) {
      fileSet.add(f);
    }
  }
  return [...fileSet].sort();
}

function searchWithNode(pattern, files, root) {
  let regex;
  try {
    regex = new RegExp(pattern, 'i');
  } catch (err) {
    console.error(`Invalid search pattern "${pattern}": ${err.message}`);
    process.exitCode = 2;
    return;
  }
  let hits = 0;
  for (const rel of files) {
    const lines = readFileSync(join(root, rel), 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (regex.test(lines[i])) {
        console.log(`${rel}:${i + 1}:${lines[i]}`);
        hits++;
      }
    }
  }
  if (hits === 0) {
    console.error(`No contract matches for "${pattern}".`);
    process.exitCode = 1;
  }
}

function cmdSearch(entries, args, root = process.cwd()) {
  const { domain, pattern } = parseSearchArgs(args);
  if (!pattern) {
    console.error(
      'Usage: node tools/scripts/contract.mjs search <pattern> [--domain daemon|frontend|server|sandboxes|proto]',
    );
    process.exitCode = 1;
    return;
  }

  const files = collectSearchFiles(entries, domain, root);
  if (files.length === 0) {
    console.error(`No contract files found for domain "${domain ?? 'all'}".`);
    process.exitCode = 1;
    return;
  }

  const rg = spawnSync(
    'rg',
    ['--no-heading', '-n', '-i', '--color', 'never', '--', pattern, ...files],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
    },
  );

  if (rg.error?.code === 'ENOENT') {
    searchWithNode(pattern, files, root);
    return;
  }
  if (rg.stdout) {
    process.stdout.write(rg.stdout);
  }
  if (rg.status === 1) {
    console.error(`No contract matches for "${pattern}".`);
    process.exitCode = 1;
    return;
  }
  if (rg.status !== 0) {
    if (rg.stderr) {
      process.stderr.write(rg.stderr);
    }
    process.exitCode = rg.status ?? 2;
  }
}

function main() {
  const args = process.argv.slice(2);
  const entries = parseModuleIndex();
  const cmd = args[0];

  if (!cmd || cmd === 'list') {
    cmdList(entries, args[1]);
    return;
  }
  if (cmd === 'read') {
    cmdRead(entries, args[1]);
    return;
  }
  if (cmd === 'search') {
    cmdSearch(entries, args.slice(1));
    return;
  }
  if (cmd === '-h' || cmd === '--help' || cmd === 'help') {
    console.log(
      [
        'Usage:',
        '  node tools/scripts/contract.mjs list [filter]',
        '  node tools/scripts/contract.mjs read <module>',
        '  node tools/scripts/contract.mjs search <pattern> [--domain daemon|frontend|server|sandboxes|proto]',
      ].join('\n'),
    );
    return;
  }
  cmdRead(entries, cmd);
}

main();
