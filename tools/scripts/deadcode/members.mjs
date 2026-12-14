import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SyntaxKind } from 'typescript/unstable/ast';
import { API } from 'typescript/unstable/sync';
import {
  exemptionFor,
  isTypeScriptTest,
  isTypeScriptTestSupport,
  lineAt,
  listFiles,
} from './paths.mjs';

// Interface member check for `*.interface.ts` contracts, through the TypeScript 7 API.
// Input: the normalized config and the repo root.
// Output: findings { kind, file, line, name, message }.
// Errors: throws when the TypeScript API cannot open a project.
// Side effects: starts one TypeScript server process and closes it before returning.
//
// A member is used when a non-test file references it outside its own declaration and outside
// the declarations that implement it. Every tsconfig is queried, because a contract in one
// package is often consumed from another package's project.

const DECLARATIONS = new Set([
  SyntaxKind.MethodDeclaration,
  SyntaxKind.MethodSignature,
  SyntaxKind.PropertyDeclaration,
  SyntaxKind.PropertySignature,
  SyntaxKind.GetAccessor,
  SyntaxKind.SetAccessor,
]);
// The DI container calls dispose() through IDisposable, which find-references cannot connect
// to the service's own declaration.
const CONTAINER_MEMBERS = new Set(['dispose']);

export function checkMembers(config, { root, dirs = ['frontend/apps', 'frontend/packages'] }) {
  const skipped = (file) => exemptionFor(config, file) !== undefined;
  const projects = dirs
    .flatMap((dir) => listFiles(root, dir, /^tsconfig.*\.json$/))
    .filter((file) => !skipped(file));
  const contracts = dirs
    .flatMap((dir) => listFiles(root, dir, /\.interface\.ts$/))
    .filter((file) => !skipped(file) && !isTypeScriptTestSupport(file));

  const api = new API({ cwd: root });
  try {
    const snapshot = api.updateSnapshot({
      openProjects: projects.map((project) => join(root, project)),
    });
    const members = new Map();
    const covered = new Set();
    for (const project of snapshot.getProjects()) {
      for (const file of contracts) {
        const source = project.program.getSourceFile(join(root, file));
        if (!source) {
          continue;
        }
        covered.add(file);
        collect(project, source, file, root, members);
      }
    }

    const findings = contracts
      .filter((file) => !covered.has(file))
      .map((file) => ({
        kind: 'uncovered-interface',
        file,
        line: 0,
        name: '',
        message:
          'No tsconfig includes this contract, so its members cannot be checked. Add it to a project.',
      }));
    for (const member of members.values()) {
      if (member.production === 0) {
        findings.push({
          kind: 'unused-member',
          file: member.file,
          line: member.line,
          name: member.name,
          message:
            member.tests > 0
              ? 'Only tests use this interface member. Remove it or use it from production code.'
              : 'Nothing uses this interface member. Remove it.',
        });
      }
    }
    return findings;
  } finally {
    api.close();
  }
}

function collect(project, source, file, root, members) {
  const text = readFileSync(join(root, file), 'utf8');
  const visit = (node) => {
    if (node.kind === SyntaxKind.InterfaceDeclaration) {
      for (const member of node.members) {
        const name = member.name?.text;
        if (!name || CONTAINER_MEMBERS.has(name)) {
          continue;
        }
        const key = `${file}|${node.name.text}.${name}`;
        const entry = members.get(key) ?? {
          file,
          line: lineAt(text, member.name.end),
          name: `${node.name.text}.${name}`,
          production: 0,
          tests: 0,
          seen: new Set(),
        };
        members.set(key, entry);
        countReferences(project, member.name, root, entry);
      }
    }
    node.forEachChild(visit);
  };
  visit(source);
}

function countReferences(project, name, root, entry) {
  const references = project.checker
    .getReferencedSymbolsForNode(name, name.pos)
    .flatMap((symbol) => symbol.references);
  for (const reference of references) {
    const target = reference.resolve(project);
    const where = `${reference.path}:${target?.pos}`;
    // Projects overlap, so the same reference can come back from several of them.
    if (entry.seen.has(where) || isDeclarationName(target)) {
      continue;
    }
    entry.seen.add(where);
    const referrer = relative(root, reference.path);
    if (isTypeScriptTest(referrer) || isTypeScriptTestSupport(referrer)) {
      entry.tests++;
    } else {
      entry.production++;
    }
  }
}

const isDeclarationName = (node) =>
  node?.parent && DECLARATIONS.has(node.parent.kind) && node.parent.name === node;
