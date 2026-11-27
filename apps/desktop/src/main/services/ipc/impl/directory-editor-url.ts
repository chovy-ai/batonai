import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Validates a local directory and encodes a Cursor URL. Reads metadata; failures reject. */
export async function directoryEditorUrl(input: unknown): Promise<string> {
  if (typeof input !== 'string' || !input || input.includes('\0')) {
    throw new Error('Invalid editor directory');
  }
  const path = input.startsWith('~/') ? join(homedir(), input.slice(2)) : input;
  if (!isAbsolute(path)) {
    throw new Error('Editor directory must be absolute');
  }
  if (!(await stat(path)).isDirectory()) {
    throw new Error('Editor directory must be a folder');
  }
  // Keep path punctuation and Unicode out of URL query/fragment syntax.
  const pathname = pathToFileURL(path).pathname;
  return `cursor://file${pathname}${pathname.endsWith('/') ? '' : '/'}`;
}
