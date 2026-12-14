import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
export function resolveAsset(root: string, address: string): string {
  const url = new URL(address);
  if (url.protocol !== 'app:' || url.host !== 'batonai') {
    throw new Error('Invalid application origin');
  }
  const path = decodeURIComponent(url.pathname);
  if (path.includes('\0') || path.includes('\\')) {
    throw new Error('Invalid application path');
  }
  const base = realpathSync(root);
  const candidate = realpathSync(resolve(base, `.${path === '/' ? '/index.html' : path}`));
  const offset = relative(base, candidate);
  if (isAbsolute(offset) || offset === '..' || offset.startsWith(`..${sep}`)) {
    throw new Error('Path escapes renderer root');
  }
  return candidate;
}
