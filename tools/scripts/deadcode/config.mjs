import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { isUnder } from './paths.mjs';

// Reads and validates deadcode.yaml. Input: the file text and the repo root used to check that
// listed paths exist. Output: a normalized config. Errors: throws one Error that lists every
// problem found, so a single run shows all of them.

const CATEGORIES = ['infra', 'unreleased', 'example', 'generated'];
const TOP_LEVEL = ['mode', 'exempt', 'devEntries', 'dependencies'];

export function loadConfig(root) {
  return parseConfig(readFileSync(join(root, 'tools/deadcode.yaml'), 'utf8'), root);
}

export function parseConfig(text, root) {
  const raw = parse(text) ?? {};
  const problems = [];
  for (const key of Object.keys(raw)) {
    if (!TOP_LEVEL.includes(key)) {
      problems.push(`Unknown key "${key}". Allowed keys: ${TOP_LEVEL.join(', ')}.`);
    }
  }
  if (!['report', 'enforce'].includes(raw.mode)) {
    problems.push('mode must be "report" or "enforce".');
  }
  const exempt = parseExempt(raw.exempt, root, problems);
  const devEntries = parseDevEntries(raw.devEntries, root, problems);
  const dependencies = parseDependencies(raw.dependencies, root, problems);
  if (problems.length) {
    throw new Error(
      `deadcode.yaml is invalid:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`,
    );
  }
  return { mode: raw.mode, exempt, devEntries, dependencies };
}

function parseExempt(section, root, problems) {
  const exempt = [];
  for (const key of Object.keys(section ?? {})) {
    if (!CATEGORIES.includes(key)) {
      problems.push(`exempt: unknown category "${key}". Allowed: ${CATEGORIES.join(', ')}.`);
    }
  }
  for (const category of CATEGORIES) {
    const items = section?.[category] ?? [];
    if (!Array.isArray(items)) {
      problems.push(`exempt.${category} must be a list.`);
      continue;
    }
    const where = `exempt.${category}`;
    for (const item of items) {
      // Unreleased entries carry a reason because they are expected to leave the list.
      const unreleased = category === 'unreleased';
      if (unreleased) {
        requireReason(item, where, problems);
      }
      const path = unreleased ? item?.path : item;
      if (checkDirectory(path, where, root, problems)) {
        exempt.push({ path, category });
      }
    }
  }
  checkOverlaps(exempt, problems);
  return exempt;
}

function checkOverlaps(exempt, problems) {
  for (const [index, entry] of exempt.entries()) {
    const overlap = exempt.find(
      (other, otherIndex) => otherIndex !== index && isUnder(entry.path, other.path),
    );
    if (overlap) {
      problems.push(`exempt: "${entry.path}" is already covered by "${overlap.path}".`);
    }
  }
}

function parseDevEntries(items, root, problems) {
  const devEntries = [];
  for (const item of items ?? []) {
    requireReason(item, 'devEntries', problems);
    if (checkDirectory(item?.path, 'devEntries', root, problems)) {
      devEntries.push(item.path);
    }
  }
  return devEntries;
}

function parseDependencies(items, root, problems) {
  const dependencies = [];
  for (const item of items ?? []) {
    const where = `dependencies: "${item?.name}"`;
    if (typeof item?.name !== 'string' || typeof item?.usedBy !== 'string') {
      problems.push(`${where} needs "name" and "usedBy".`);
      continue;
    }
    const user = join(root, item.usedBy);
    const mention = item.mentions ?? item.name;
    if (!existsSync(user)) {
      problems.push(`${where}: usedBy file "${item.usedBy}" does not exist.`);
    } else if (readFileSync(user, 'utf8').includes(mention)) {
      dependencies.push(item.name);
    } else {
      problems.push(
        `${where}: "${item.usedBy}" no longer mentions "${mention}". Remove the dependency or the entry.`,
      );
    }
  }
  return dependencies;
}

function requireReason(item, where, problems) {
  if (typeof item?.reason !== 'string' || item.reason.trim() === '') {
    problems.push(`${where}: "${item?.path ?? item?.name}" needs a reason.`);
  }
}

function checkDirectory(path, where, root, problems) {
  if (typeof path !== 'string' || path === '') {
    problems.push(`${where}: path must be a non-empty string.`);
    return false;
  }
  const malformed =
    path.startsWith('/') ||
    path.endsWith('/') ||
    path.split('/').some((part) => ['', '.', '..'].includes(part));
  if (malformed) {
    problems.push(
      `${where}: "${path}" must be a repo-relative directory without "./", ".." or a trailing "/".`,
    );
    return false;
  }
  const full = join(root, path);
  if (!existsSync(full) || !statSync(full).isDirectory()) {
    problems.push(`${where}: directory "${path}" does not exist. Remove the stale entry.`);
    return false;
  }
  return true;
}
