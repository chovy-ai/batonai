import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { exemptionFor, isGoTestSupport } from './paths.mjs';

// Go dead-code check over every module in go.work.
// Input: the normalized config, the repo root and the deadcode binary path.
// Output: findings { kind, file, line, name, message }.
// Errors: rejects when go or deadcode fails; the error carries the command and its stderr.
// Side effects: runs `go list` as parallel child processes and deadcode one at a time, read-only.
// Each deadcode run type-checks the whole workspace (about 3.5 GB with -test), so running them
// in parallel exhausted a 7 GB CI runner.
//
// A function is dead when deadcode reports it in every build that compiles its file, so a
// function in a `//go:build dev` file only needs to be dead in the dev build.

const BUILDS = [
  { name: 'default', flags: [] },
  { name: 'dev', flags: ['-tags', 'dev'] },
];
const PACKAGE_FORMAT = '{{.ImportPath}}\t{{.Name}}\t{{.Dir}}\t{{join .GoFiles ","}}';
const TEST_FORMAT = '{{.ImportPath}}\t{{join .Deps ","}}';

export async function checkGo(config, { root, deadcode }) {
  const run = promisify(execFile);
  const goroot = (await run('go', ['env', 'GOROOT'], { cwd: root })).stdout.trim();
  // deadcode type-checks with the first `go` on PATH; put the toolchain go.work selected first.
  const env = { ...process.env, PATH: `${goroot}/bin:${process.env.PATH}` };
  const exec = async (command, args) => {
    try {
      return (await run(command, args, { cwd: root, env, maxBuffer: 256 * 1024 * 1024 })).stdout;
    } catch (error) {
      throw new Error(`running ${command} ${args.join(' ')}: ${error.stderr || error.message}`);
    }
  };
  let deadcodeQueue = Promise.resolve();
  const execDeadcode = (args) => {
    const result = deadcodeQueue.then(() => exec(deadcode, args));
    deadcodeQueue = result.catch(() => {});
    return result;
  };

  const modules = workspaceModules(root);
  const patterns = modules.map((module) => `./${module.dir}/...`);
  const filter = `^(?:${modules.map((module) => module.path.replaceAll('.', '\\.')).join('|')})(?:/|$)`;

  const builds = await Promise.all(
    BUILDS.map(async (build) => {
      const packages = parsePackages(
        root,
        await exec('go', ['list', ...build.flags, '-f', PACKAGE_FORMAT, ...patterns]),
      );
      const mains = packages.filter((pkg) => pkg.name === 'main').map((pkg) => pkg.importPath);
      const [linked, dead, deadInTests, tests] = await Promise.all([
        exec('go', ['list', ...build.flags, '-deps', '-f', '{{.ImportPath}}', ...mains]),
        execDeadcode([...build.flags, '-json', '-filter', filter, ...mains]),
        execDeadcode([...build.flags, '-test', '-json', '-filter', filter, ...patterns]),
        exec('go', ['list', ...build.flags, '-test', '-f', TEST_FORMAT, ...patterns]),
      ]);
      return {
        name: build.name,
        packages,
        linked: new Set(linked.split('\n').filter(Boolean)),
        dead: parseDeadcode(root, dead),
        deadInTests: parseDeadcode(root, deadInTests),
        testImports: parseTestImports(tests),
      };
    }),
  );
  return goFindings(config, builds);
}

/** Combines per-build results into findings. Exported for the fixture tests. */
export function goFindings(config, builds) {
  const exempt = (dir) => exemptionFor(config, dir) !== undefined;
  return [...funcFindings(builds, exempt), ...packageFindings(builds, exempt)];
}

function funcFindings(builds, exempt) {
  const findings = [];
  const compiledIn = (file) =>
    builds.filter((build) => build.packages.some((pkg) => pkg.files.has(file)));
  const deadEverywhere = (func, set) =>
    compiledIn(func.file).every((build) => build[set].has(func.key));
  // The production pass judges business code; the test pass judges test support only.
  // Generated helpers such as gomock recorders follow the interface, not the tests.
  const judged = (func, set) => {
    const testSupport = isGoTestSupport(func.pkg);
    return (
      testSupport === (set === 'deadInTests') &&
      !(testSupport && func.generated) &&
      !exempt(func.dir) &&
      deadEverywhere(func, set)
    );
  };

  const reported = new Set();
  for (const set of ['dead', 'deadInTests']) {
    for (const func of builds.flatMap((build) => [...build[set].values()])) {
      if (reported.has(func.key) || !judged(func, set)) {
        continue;
      }
      reported.add(func.key);
      const testSupport = set === 'deadInTests';
      findings.push({
        kind: testSupport ? 'unused-test-helper' : 'unreachable-func',
        file: func.file,
        line: func.line,
        name: func.name,
        message: testSupport
          ? 'No test calls this helper. Remove it.'
          : 'No binary reaches this function in any build; only tests or nothing call it. Remove it, call it from production code, or list its package under exempt.unreleased.',
      });
    }
  }
  return findings;
}

function packageFindings(builds, exempt) {
  const findings = [];
  const packages = new Map();
  for (const build of builds) {
    for (const pkg of build.packages) {
      packages.set(pkg.importPath, pkg);
    }
  }
  const linked = (importPath) => builds.some((build) => build.linked.has(importPath));
  const imported = (importPath) => builds.some((build) => build.testImports.has(importPath));
  for (const pkg of packages.values()) {
    if (pkg.name === 'main' || pkg.files.size === 0) {
      continue;
    }
    const problem = packageProblem(pkg, {
      linked: linked(pkg.importPath),
      imported: imported(pkg.importPath),
      exempt: exempt(pkg.dir),
    });
    if (problem) {
      findings.push({ ...problem, file: pkg.dir, line: 0, name: pkg.importPath });
    }
  }
  return findings;
}

// Returns the package-level finding for one package, or undefined. Linking test support into
// a binary is reported even for exempt packages, because exemptions only waive missing use.
function packageProblem(pkg, { linked, imported, exempt }) {
  const testSupport = isGoTestSupport(pkg.importPath);
  if (testSupport && linked) {
    return {
      kind: 'test-support-linked',
      message: 'A binary links this test-support package. Import it only from _test.go files.',
    };
  }
  if (exempt) {
    return undefined;
  }
  if (testSupport && !imported) {
    return {
      kind: 'unused-test-support',
      message: 'No test imports this test-support package. Remove it.',
    };
  }
  if (!(testSupport || linked)) {
    return {
      kind: 'unlinked-package',
      message:
        'No binary links this package in any build. Remove it, import it from production code, or list it under exempt.unreleased.',
    };
  }
  return undefined;
}

function workspaceModules(root) {
  const work = readFileSync(join(root, 'go.work'), 'utf8');
  const dirs = [...work.matchAll(/^\s*(?:use\s+)?\.\/([\w./-]+)\s*$/gm)].map((match) => match[1]);
  return dirs.map((dir) => {
    const path = /^module\s+(\S+)/m.exec(readFileSync(join(root, dir, 'go.mod'), 'utf8'))?.[1];
    if (!path) {
      throw new Error(`reading module path: ${dir}/go.mod has no module line`);
    }
    return { dir, path };
  });
}

function parsePackages(root, output) {
  return output
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [importPath, name, dir, files] = line.split('\t');
      const rel = relative(root, dir);
      return {
        importPath,
        name,
        dir: rel,
        files: new Set(files ? files.split(',').map((file) => `${rel}/${file}`) : []),
      };
    });
}

/** Parses `deadcode -json` output into a map keyed by position and name. */
export function parseDeadcode(root, output) {
  const funcs = new Map();
  for (const pkg of JSON.parse(output || '[]') ?? []) {
    for (const func of pkg.Funcs) {
      const file = relative(root, resolve(root, func.Position.File));
      const key = `${file}:${func.Position.Line}:${func.Position.Col}:${func.Name}`;
      funcs.set(key, {
        key,
        pkg: pkg.Path,
        name: func.Name,
        file,
        dir: file.slice(0, file.lastIndexOf('/')),
        line: func.Position.Line,
        generated: func.Generated,
      });
    }
  }
  return funcs;
}

/** Returns the test-support packages that some other package's tests import. */
export function parseTestImports(output) {
  const imports = new Set();
  for (const line of output.split('\n').filter(Boolean)) {
    const [entry, deps = ''] = line.split('\t');
    // Only test variants count: "p [p.test]", "p_test [p.test]" and the "p.test" main.
    if (!entry.includes(' [') && !entry.endsWith('.test')) {
      continue;
    }
    const owner = entry.split(' ')[0].replace(/(?:_test|\.test)$/, '');
    for (const dep of deps.split(',')) {
      const importPath = dep.split(' [')[0];
      if (importPath && importPath !== owner && isGoTestSupport(importPath)) {
        imports.add(importPath);
      }
    }
  }
  return imports;
}
