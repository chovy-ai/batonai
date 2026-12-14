import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const RULE = 'DEP-PATCH-01';
const WORKSPACE_FILE = 'pnpm-workspace.yaml';
const PATCHES_DIR = 'frontend/patches';
const MANIFEST_FILE = 'frontend/patches/manifest.yaml';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const REQUIRED_FIELDS = ['package', 'patch', 'approved_by', 'approved_at', 'reason', 'remove_when'];

const skippedDirectories = new Set([
  '.git',
  '.tools',
  '.turbo',
  'bin',
  'dist',
  'node_modules',
  'out',
  'release',
]);

function normalizePath(value) {
  return value.replaceAll('\\', '/').replace(/^\.\//, '');
}

function findLine(text, needle) {
  if (!needle) {
    return 1;
  }
  const index = text.indexOf(needle);
  if (index < 0) {
    return 1;
  }
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

function listPackageJsonFiles(directory, results = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skippedDirectories.has(entry.name)) {
        continue;
      }
      const next = directory === '.' ? entry.name : `${directory}/${entry.name}`;
      listPackageJsonFiles(next, results);
    } else if (entry.isFile() && entry.name === 'package.json') {
      results.push(directory === '.' ? entry.name : `${directory}/${entry.name}`);
    }
  }
  return results;
}

function listPatchFiles(root) {
  const patchesPath = join(root, PATCHES_DIR);
  if (!existsSync(patchesPath)) {
    return { patchFiles: [], unexpectedFiles: [] };
  }
  const patchFiles = [];
  const unexpectedFiles = [];
  for (const entry of readdirSync(patchesPath, { withFileTypes: true })) {
    const rel = `${PATCHES_DIR}/${entry.name}`;
    if (!entry.isFile()) {
      unexpectedFiles.push(rel);
      continue;
    }
    if (rel === MANIFEST_FILE) {
      continue;
    }
    if (entry.name.endsWith('.patch')) {
      patchFiles.push(rel);
    } else {
      unexpectedFiles.push(rel);
    }
  }
  return { patchFiles: patchFiles.sort(), unexpectedFiles: unexpectedFiles.sort() };
}

function readWorkspacePatches(root, reject) {
  const workspacePath = join(root, WORKSPACE_FILE);
  if (!existsSync(workspacePath)) {
    return { entries: new Map(), rawText: '' };
  }
  const rawText = readFileSync(workspacePath, 'utf8');
  let parsed;
  try {
    parsed = parseYaml(rawText);
  } catch (error) {
    reject(RULE, WORKSPACE_FILE, 1, `Invalid YAML in ${WORKSPACE_FILE}: ${error.message}`);
    return { entries: new Map(), rawText };
  }
  const patched = parsed?.patchedDependencies;
  if (patched == null) {
    return { entries: new Map(), rawText };
  }
  if (typeof patched !== 'object' || Array.isArray(patched)) {
    reject(
      RULE,
      WORKSPACE_FILE,
      findLine(rawText, 'patchedDependencies'),
      'patchedDependencies must be a mapping from package specifier to patch path.',
    );
    return { entries: new Map(), rawText };
  }
  const entries = new Map();
  for (const [pkg, rawPatchPath] of Object.entries(patched)) {
    const line = findLine(rawText, pkg);
    if (typeof rawPatchPath !== 'string' || rawPatchPath.trim() === '') {
      reject(RULE, WORKSPACE_FILE, line, `Patch path for "${pkg}" must be a non-empty string.`);
      continue;
    }
    const patchPath = normalizePath(rawPatchPath.trim());
    if (!patchPath.startsWith(`${PATCHES_DIR}/`) || !patchPath.endsWith('.patch')) {
      reject(
        RULE,
        WORKSPACE_FILE,
        line,
        `Patch "${patchPath}" for "${pkg}" must live under ${PATCHES_DIR}/*.patch.`,
      );
      continue;
    }
    if (!existsSync(join(root, patchPath))) {
      reject(RULE, WORKSPACE_FILE, line, `Patch file "${patchPath}" for "${pkg}" does not exist.`);
    }
    entries.set(pkg, patchPath);
  }
  return { entries, rawText };
}

function parseManifestRecord(record, index, rawText, reject) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    reject(RULE, MANIFEST_FILE, 1, `patches[${index}] must be an object.`);
    return null;
  }
  const pkg = typeof record.package === 'string' ? record.package.trim() : '';
  const line = findLine(rawText, pkg || 'patches');
  let valid = true;
  for (const field of REQUIRED_FIELDS) {
    const value = record[field];
    if (typeof value !== 'string' || value.trim() === '') {
      reject(
        RULE,
        MANIFEST_FILE,
        line,
        `Patch entry "${pkg || `#${index}`}" must define a non-empty "${field}".`,
      );
      valid = false;
    }
  }
  const approvedAt = typeof record.approved_at === 'string' ? record.approved_at.trim() : '';
  if (approvedAt !== '' && !DATE_PATTERN.test(approvedAt)) {
    reject(
      RULE,
      MANIFEST_FILE,
      line,
      `Patch entry "${pkg || `#${index}`}" approved_at must use YYYY-MM-DD format.`,
    );
    valid = false;
  }
  if (!valid) {
    return null;
  }
  return {
    line,
    record: { ...record, package: pkg, patch: normalizePath(record.patch.trim()) },
  };
}

function readManifest(root, required, reject) {
  const manifestPath = join(root, MANIFEST_FILE);
  if (!existsSync(manifestPath)) {
    if (required) {
      reject(
        RULE,
        MANIFEST_FILE,
        1,
        `Missing ${MANIFEST_FILE}. Every dependency patch requires explicit user approval and registration.`,
      );
    }
    return { byPackage: new Map(), byPatch: new Map(), rawText: '' };
  }
  const rawText = readFileSync(manifestPath, 'utf8');
  let parsed;
  try {
    parsed = parseYaml(rawText);
  } catch (error) {
    reject(RULE, MANIFEST_FILE, 1, `Invalid YAML in ${MANIFEST_FILE}: ${error.message}`);
    return { byPackage: new Map(), byPatch: new Map(), rawText };
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.patches)) {
    reject(RULE, MANIFEST_FILE, 1, `${MANIFEST_FILE} must contain a top-level "patches" list.`);
    return { byPackage: new Map(), byPatch: new Map(), rawText };
  }

  const byPackage = new Map();
  const byPatch = new Map();
  for (const [index, rawRecord] of parsed.patches.entries()) {
    const validated = parseManifestRecord(rawRecord, index, rawText, reject);
    if (!validated) {
      continue;
    }
    const { line, record } = validated;
    if (byPackage.has(record.package)) {
      reject(
        RULE,
        MANIFEST_FILE,
        line,
        `Duplicate patch manifest entry for package "${record.package}".`,
      );
      continue;
    }
    if (byPatch.has(record.patch)) {
      reject(
        RULE,
        MANIFEST_FILE,
        line,
        `Duplicate patch manifest entry for patch file "${record.patch}".`,
      );
      continue;
    }
    byPackage.set(record.package, record);
    byPatch.set(record.patch, record);
  }
  return { byPackage, byPatch, rawText };
}

/**
 * Enforces DEP-PATCH-01: dependency patches may only be declared in pnpm-workspace.yaml,
 * and frontend/patches/*.patch, pnpm-workspace.yaml patchedDependencies, and
 * frontend/patches/manifest.yaml must stay in strict 1:1 correspondence with approval
 * metadata and removal criteria.
 */
export function checkDependencyPatches(reject, root = '.') {
  for (const pkgFile of listPackageJsonFiles(root)) {
    const raw = readFileSync(join(root, pkgFile), 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    if (parsed?.patchedDependencies || parsed?.pnpm?.patchedDependencies) {
      reject(
        RULE,
        pkgFile,
        findLine(raw, 'patchedDependencies'),
        `Declare patchedDependencies only in ${WORKSPACE_FILE} after user approval and register them in ${MANIFEST_FILE}.`,
      );
    }
  }

  const { entries: workspacePatches, rawText: workspaceText } = readWorkspacePatches(root, reject);
  const { patchFiles, unexpectedFiles } = listPatchFiles(root);
  for (const file of unexpectedFiles) {
    reject(
      RULE,
      file,
      1,
      `Unexpected file in ${PATCHES_DIR}/. Only approved *.patch files and ${MANIFEST_FILE} are allowed.`,
    );
  }

  const requiresManifest = workspacePatches.size > 0 || patchFiles.length > 0;
  const { byPackage: manifestByPackage, rawText: manifestText } = readManifest(
    root,
    requiresManifest,
    reject,
  );

  const referencedPatchFiles = new Set();
  for (const [pkg, patchPath] of workspacePatches) {
    referencedPatchFiles.add(patchPath);
    const manifestEntry = manifestByPackage.get(pkg);
    if (!manifestEntry) {
      reject(
        RULE,
        WORKSPACE_FILE,
        findLine(workspaceText, pkg),
        `Patch for "${pkg}" is not registered in ${MANIFEST_FILE}. Obtain user approval and document reason and remove_when first.`,
      );
      continue;
    }
    if (manifestEntry.patch !== patchPath) {
      reject(
        RULE,
        MANIFEST_FILE,
        findLine(manifestText, pkg),
        `Manifest patch path "${manifestEntry.patch}" for "${pkg}" does not match ${WORKSPACE_FILE} ("${patchPath}").`,
      );
    }
  }

  for (const patchFile of patchFiles) {
    if (!referencedPatchFiles.has(patchFile)) {
      reject(
        RULE,
        patchFile,
        1,
        `Orphan patch file "${patchFile}" is not declared in ${WORKSPACE_FILE} patchedDependencies.`,
      );
    }
  }

  for (const [pkg] of manifestByPackage) {
    if (!workspacePatches.has(pkg)) {
      reject(
        RULE,
        MANIFEST_FILE,
        findLine(manifestText, pkg),
        `Stale manifest entry for "${pkg}" is no longer declared in ${WORKSPACE_FILE} patchedDependencies.`,
      );
    }
  }
}
