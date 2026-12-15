export interface ParsedFileLink {
  readonly raw: string;
  readonly path: string;
  readonly line?: number;
  readonly column?: number;
  readonly displayName: string;
  readonly parentName?: string;
}

const KNOWN_FILE_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'json',
  'md',
  'mdx',
  'css',
  'scss',
  'html',
  'yml',
  'yaml',
  'toml',
  'py',
  'go',
  'rs',
  'rb',
  'java',
  'kt',
  'swift',
  'c',
  'cc',
  'cpp',
  'h',
  'hpp',
  'sh',
  'bash',
  'zsh',
  'sql',
  'proto',
  'txt',
  'env',
  'lock',
  'xml',
  'csv',
  'tsv',
  'log',
  'ini',
  'cfg',
  'conf',
  'vue',
  'svelte',
  'php',
  'dart',
  'lua',
  'scala',
  'r',
  'graphql',
  'gql',
  'prisma',
  'tf',
  'hcl',
  'svg',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'avif',
  'bmp',
  'ico',
  'pdf',
  'xlsx',
  'xls',
  'docx',
  'doc',
  'pptx',
  'ppt',
  'zip',
  'tar',
  'gz',
  'mp4',
  'webm',
  'mp3',
  'wav',
]);

const CODE_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'go',
  'rs',
  'rb',
  'java',
  'kt',
  'swift',
  'c',
  'cc',
  'cpp',
  'h',
  'hpp',
  'css',
  'scss',
  'html',
  'xml',
  'sql',
  'proto',
  'sh',
  'bash',
  'zsh',
  'json',
  'yml',
  'yaml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'vue',
  'svelte',
  'php',
  'dart',
  'lua',
  'scala',
  'r',
  'graphql',
  'gql',
  'prisma',
  'tf',
  'hcl',
]);

export function isExternalHref(href: string): boolean {
  const lower = href.trim().toLowerCase();
  return (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  );
}

export function isFileHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || isExternalHref(trimmed)) {
    return false;
  }
  if (
    trimmed.startsWith('file://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    /^[a-zA-Z]:[\\/]/.test(trimmed)
  ) {
    return true;
  }
  if (trimmed.includes('://') || trimmed.includes(' ')) {
    return false;
  }
  return looksLikeRelativeFilePath(trimmed);
}

export function looksLikeRelativeFilePath(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 260 || /\s/.test(trimmed)) {
    return false;
  }
  if (isExternalHref(trimmed) || trimmed.startsWith('#') || trimmed.includes('://')) {
    return false;
  }
  const stripped = stripLineSuffix(trimmed).path;
  if (stripped.startsWith('/') || stripped.startsWith('./') || stripped.startsWith('../')) {
    return stripped.length > 2;
  }
  if (/^[a-zA-Z]:[\\/]/.test(stripped)) {
    return true;
  }
  if (!stripped.includes('/') && !stripped.includes('\\')) {
    const dotIdx = stripped.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === stripped.length - 1) {
      return false;
    }
    const ext = stripped.slice(dotIdx + 1).toLowerCase();
    return KNOWN_FILE_EXTENSIONS.has(ext) && /^[a-zA-Z0-9._-]+$/.test(stripped);
  }
  const segments = stripped.split(/[\\/]/).filter(Boolean);
  if (segments.length < 2) {
    return false;
  }
  const last = segments.at(-1) ?? '';
  const dotIdx = last.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < last.length - 1) {
    const ext = last.slice(dotIdx + 1).toLowerCase();
    return KNOWN_FILE_EXTENSIONS.has(ext);
  }
  return false;
}

export function stripLineSuffix(raw: string): { path: string; line?: number; column?: number } {
  const withoutFileScheme = raw.startsWith('file://')
    ? decodeURIComponent(raw.slice('file://'.length))
    : raw;
  const hashLine = /^(.+)#L(\d+)(?:C(\d+))?$/i.exec(withoutFileScheme);
  if (hashLine?.[1] && hashLine[2]) {
    return {
      path: hashLine[1],
      line: Number.parseInt(hashLine[2], 10),
      column: hashLine[3] ? Number.parseInt(hashLine[3], 10) : undefined,
    };
  }
  const colonLine = /^(.+):(\d+)(?::(\d+))?$/.exec(withoutFileScheme);
  if (colonLine?.[1] && colonLine[2]) {
    return {
      path: colonLine[1],
      line: Number.parseInt(colonLine[2], 10),
      column: colonLine[3] ? Number.parseInt(colonLine[3], 10) : undefined,
    };
  }
  return { path: withoutFileScheme };
}

export function parseFileLink(raw: string): ParsedFileLink {
  const { path, line, column } = stripLineSuffix(raw.trim());
  const normalized = path.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  const displayName = segments.at(-1) ?? normalized;
  const parentName = segments.length >= 2 ? segments.at(-2) : undefined;
  return { raw, path, line, column, displayName, parentName };
}

export function resolveFullPath(path: string, cwd?: string): string {
  if (path.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(path)) {
    return path;
  }
  if (!cwd) {
    return path;
  }
  const base = cwd.endsWith('/') ? cwd.slice(0, -1) : cwd;
  const rel = path.startsWith('./') ? path.slice(2) : path;
  return `${base}/${rel}`;
}

export function isCodeFilePath(path: string): boolean {
  const dotIdx = path.lastIndexOf('.');
  if (dotIdx < 0) {
    return false;
  }
  return CODE_EXTENSIONS.has(path.slice(dotIdx + 1).toLowerCase());
}

export function isImageFilePath(path: string): boolean {
  const dotIdx = path.lastIndexOf('.');
  if (dotIdx < 0) {
    return false;
  }
  const ext = path.slice(dotIdx + 1).toLowerCase();
  return (
    ext === 'png' ||
    ext === 'jpg' ||
    ext === 'jpeg' ||
    ext === 'webp' ||
    ext === 'gif' ||
    ext === 'svg'
  );
}

export function collectDuplicateBasenames(text: string): ReadonlySet<string> {
  const byName = new Map<string, Set<string>>();
  const tokens = text.split(/[\s`()[\]"'<>]+/);
  for (const token of tokens) {
    if (!looksLikeRelativeFilePath(token)) {
      continue;
    }
    const parsed = parseFileLink(token);
    const paths = byName.get(parsed.displayName) ?? new Set<string>();
    paths.add(parsed.path);
    byName.set(parsed.displayName, paths);
  }
  const duplicates = new Set<string>();
  for (const [name, paths] of byName.entries()) {
    if (paths.size > 1) {
      duplicates.add(name);
    }
  }
  return duplicates;
}
