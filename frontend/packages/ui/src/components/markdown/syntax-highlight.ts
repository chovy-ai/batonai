import {
  type DiffsHighlighter,
  getSharedHighlighter,
  type SupportedLanguages,
} from '@pierre/diffs';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  DIFF_THEME_NAMES,
  PREFERRED_HIGHLIGHTER,
  resolveDiffThemeName,
} from '../code-review/diff-theme';

const MAX_CACHE_ENTRIES = 500;
const highlightCache = new Map<string, string>();
const highlighterPromiseCache = new Map<string, Promise<DiffsHighlighter>>();

const SHELL_LANGUAGES = new Set([
  'sh',
  'bash',
  'zsh',
  'fish',
  'shell',
  'shellscript',
  'powershell',
  'pwsh',
  'console',
]);

const MARKDOWN_LANGUAGES = new Set(['md', 'markdown', 'mdx']);

const PLAIN_LANGUAGES = new Set(['', 'text', 'txt', 'plain', 'plaintext']);

const LANGUAGE_ALIASES: Readonly<Record<string, string>> = {
  ts: 'typescript',
  js: 'javascript',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  dockerfile: 'docker',
  'c++': 'cpp',
  'c#': 'csharp',
  cs: 'csharp',
  ps1: 'powershell',
  pwsh: 'powershell',
};

function getHighlighterForLanguage(language: string): Promise<DiffsHighlighter> {
  const cached = highlighterPromiseCache.get(language);
  if (cached) {
    return cached;
  }
  const promise = getSharedHighlighter({
    themes: Object.values(DIFF_THEME_NAMES),
    langs: [language as SupportedLanguages],
    preferredHighlighter: PREFERRED_HIGHLIGHTER,
  }).catch((error) => {
    if (language === 'text') {
      highlighterPromiseCache.delete(language);
      throw error;
    }
    return getHighlighterForLanguage('text');
  });
  highlighterPromiseCache.set(language, promise);
  return promise;
}

export function normalizeCodeLanguage(raw?: string): string {
  const cleaned = (raw ?? '').trim().toLowerCase();
  if (!cleaned) {
    return 'text';
  }
  return LANGUAGE_ALIASES[cleaned] ?? cleaned;
}

export function isShellLanguage(raw?: string): boolean {
  return SHELL_LANGUAGES.has((raw ?? '').trim().toLowerCase());
}

export function isMarkdownLanguage(raw?: string): boolean {
  return MARKDOWN_LANGUAGES.has((raw ?? '').trim().toLowerCase());
}

export function isPlaintextLanguage(raw?: string): boolean {
  return PLAIN_LANGUAGES.has((raw ?? '').trim().toLowerCase());
}

export function isSafeShellCommand(code: string): boolean {
  const trimmed = code.trim();
  if (!trimmed) {
    return false;
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed.charCodeAt(i);
    if ((ch < 32 && ch !== 9 && ch !== 10 && ch !== 13) || ch === 127) {
      return false;
    }
  }
  return true;
}

export function extractFenceTitle(meta?: string): string | undefined {
  if (!meta) {
    return undefined;
  }
  const doubleQuoted = /title="([^"]+)"/.exec(meta);
  if (doubleQuoted?.[1]) {
    return doubleQuoted[1].trim();
  }
  const singleQuoted = /title='([^']+)'/.exec(meta);
  if (singleQuoted?.[1]) {
    return singleQuoted[1].trim();
  }
  return undefined;
}

function getThemeSnapshot(): 'light' | 'dark' {
  if (typeof document === 'undefined') {
    return 'light';
  }
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return () => undefined;
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
}

export function useResolvedColorScheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => 'light');
}

function setCachedHtml(key: string, html: string): void {
  if (highlightCache.has(key)) {
    highlightCache.delete(key);
  } else if (highlightCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = highlightCache.keys().next().value;
    if (oldest !== undefined) {
      highlightCache.delete(oldest);
    }
  }
  highlightCache.set(key, html);
}

export function useHighlightedCode(code: string, language?: string): string | null {
  const scheme = useResolvedColorScheme();
  const normalized = normalizeCodeLanguage(language);
  const themeName = resolveDiffThemeName(scheme);
  const cacheKey = `${themeName}:${normalized}:${code}`;

  const [html, setHtml] = useState<string | null>(() => {
    if (isPlaintextLanguage(normalized)) {
      return null;
    }
    return highlightCache.get(cacheKey) ?? null;
  });

  useEffect(() => {
    if (isPlaintextLanguage(normalized) || !code) {
      setHtml(null);
      return;
    }
    const cached = highlightCache.get(cacheKey);
    if (cached !== undefined) {
      setHtml(cached);
      return;
    }

    let cancelled = false;
    void getHighlighterForLanguage(normalized)
      .then((highlighter) => {
        let rendered: string;
        try {
          rendered = highlighter.codeToHtml(code, {
            lang: normalized,
            theme: themeName,
          });
        } catch {
          rendered = highlighter.codeToHtml(code, {
            lang: 'text',
            theme: themeName,
          });
        }
        rendered = rendered.replace(
          /(<pre\b[^>]*\bstyle="[^"]*?)\bbackground-color\s*:[^;"]*;?/gi,
          '$1',
        );
        setCachedHtml(cacheKey, rendered);
        if (!cancelled) {
          setHtml(rendered);
        }
      })
      .catch(() => {
        // Fallback to plain code when highlighter fails to load in restricted environments.
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, code, normalized, themeName]);

  return html;
}
