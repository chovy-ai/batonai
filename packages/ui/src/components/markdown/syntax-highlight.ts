import { useEffect, useState, useSyncExternalStore } from 'react';
import type { BundledLanguage, Highlighter } from 'shiki';

const MAX_CACHE_ENTRIES = 500;
const highlightCache = new Map<string, string>();
let highlighterPromise: Promise<Highlighter> | null = null;
const loadedLangs = new Set<string>();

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

const INITIAL_LANGS: BundledLanguage[] = [
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'json',
  'bash',
  'css',
  'html',
  'markdown',
  'python',
  'go',
  'rust',
  'yaml',
  'sql',
  'diff',
];

function getHighlighterInstance(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = import('shiki').then(async ({ createHighlighter }) => {
      const instance = await createHighlighter({
        themes: ['github-light-high-contrast', 'github-dark-default'],
        langs: INITIAL_LANGS,
      });
      for (const lang of INITIAL_LANGS) {
        loadedLangs.add(lang);
      }
      return instance;
    });
  }
  return highlighterPromise;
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
  const shikiTheme = scheme === 'dark' ? 'github-dark-default' : 'github-light-high-contrast';
  const cacheKey = `${shikiTheme}:${normalized}:${code}`;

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
    void getHighlighterInstance()
      .then(async (highlighter) => {
        let targetLang = normalized;
        if (!loadedLangs.has(targetLang)) {
          try {
            await highlighter.loadLanguage(targetLang as BundledLanguage);
            loadedLangs.add(targetLang);
          } catch {
            targetLang = 'text';
          }
        }
        if (targetLang === 'text') {
          return;
        }
        const rendered = highlighter.codeToHtml(code, {
          lang: targetLang,
          theme: shikiTheme,
          transformers: [
            {
              pre(node) {
                if (typeof node.properties.style === 'string') {
                  node.properties.style = node.properties.style.replace(
                    /background-color\s*:[^;]+;?/gi,
                    '',
                  );
                }
              },
            },
          ],
        });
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
  }, [cacheKey, code, normalized, shikiTheme]);

  return html;
}
