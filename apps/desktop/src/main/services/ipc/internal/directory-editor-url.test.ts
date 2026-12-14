import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { directoryEditorUrl } from './directory-editor-url';

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
});

it('encodes directory punctuation as a path, never a URL query or fragment', async () => {
  const root = await mkdtemp(join(tmpdir(), 'baton-editor-'));
  directories.push(root);
  const path = join(root, '设计 #1 ? 100%');
  await mkdir(path);
  const url = new URL(await directoryEditorUrl(path));
  expect(url.protocol).toBe('cursor:');
  expect(url.host).toBe('file');
  expect(url.search).toBe('');
  expect(url.hash).toBe('');
  expect(decodeURIComponent(url.pathname)).toBe(`${path}/`);
});

it('rejects non-directory and non-local inputs before launching an editor', async () => {
  for (const input of [undefined, {}, '', 'relative/path', 'https://example.com', '/tmp/\0']) {
    await expect(directoryEditorUrl(input)).rejects.toThrow();
  }
  const root = await mkdtemp(join(tmpdir(), 'baton-editor-'));
  directories.push(root);
  const file = join(root, 'file');
  await writeFile(file, 'fixture');
  await expect(directoryEditorUrl(file)).rejects.toThrow('must be a folder');
  await expect(directoryEditorUrl(join(root, 'missing'))).rejects.toThrow();
});

it('expands only a leading home-directory shorthand', async () => {
  const url = new URL(await directoryEditorUrl('~/'));
  expect(decodeURIComponent(url.pathname)).toBe(`${homedir()}/`);
  await expect(directoryEditorUrl('~somebody/work')).rejects.toThrow('must be absolute');
});
