import { GITHUB_EMOJI_ALIASES } from './github-emoji-aliases';

let emojiMapCache: Map<string, string> | undefined;

function getEmojiMap(): Map<string, string> {
  if (!emojiMapCache) {
    const map = new Map<string, string>();
    for (const line of GITHUB_EMOJI_ALIASES.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }
      const space = trimmed.indexOf(' ');
      if (space > 0) {
        map.set(trimmed.slice(0, space), trimmed.slice(space + 1));
      }
    }
    emojiMapCache = map;
  }
  return emojiMapCache;
}

const EMOJI_SHORTCODE = /:([a-z0-9_+-]+):/gi;
const CODE_SPAN_OR_FENCE = /(\x60{3}[\s\S]*?\x60{3}|~~~[\s\S]*?~~~|\x60[^\x60\n]+\x60)/g;
const HTML_COMMENT_PATTERN = /<!--[\s\S]*?-->/gu;
const LEADING_BLANK_LINES = /^\s*\n/u;
const PROTECTED_SEGMENT =
  /(\x60{3}[\s\S]*?\x60{3}|~~~[\s\S]*?~~~|\x60[^\x60\n]+\x60|!?\[[^\]]*\]\([^)]*\)|https?:\/\/[^\s<>()]+|<[^>]+>)/g;
const ISSUE_REF_PATTERN = /(^|[^\w/\x60\x23&])\x23(\d{1,7})\b/g;
const COMMIT_SHA_PATTERN = /(^|[^\w/\x60\x23-])([0-9a-f]{40})\b/g;

export function replaceGithubEmojiShortcodes(markdown: string): string {
  if (!markdown.includes(':')) {
    return markdown;
  }
  const map = getEmojiMap();
  return markdown
    .split(CODE_SPAN_OR_FENCE)
    .map((segment, index) => {
      if (index % 2 === 1) {
        return segment;
      }
      return segment.replace(EMOJI_SHORTCODE, (full, alias: string) => {
        const hit = map.get(alias.toLowerCase());
        return hit ?? full;
      });
    })
    .join('');
}

/** Drops surrounding blank lines while preserving leading spaces for indented code blocks. */
export function trimPullRequestCommentBody(body: string): string {
  return body.replace(LEADING_BLANK_LINES, '').trimEnd();
}

/** Returns null for bodies containing only whitespace or HTML comments; otherwise returns trimmed markdown. */
export function visiblePullRequestBody(body: string): string | null {
  if (body.replace(HTML_COMMENT_PATTERN, '').trim().length === 0) {
    return null;
  }
  return trimPullRequestCommentBody(body);
}

/** Converts a markdown comment body into a concise single-line plain-text preview for collapsed cards. */
export function formatPullRequestCommentPreview(body: string): string {
  const withoutComments = body.replace(HTML_COMMENT_PATTERN, ' ');
  const withEmoji = replaceGithubEmojiShortcodes(withoutComments);
  return withEmoji
    .replace(/\x60{3}[\s\S]*?\x60{3}/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\x60*_~>\x23]/g, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

/** Links standalone `#123` issue/PR references and 40-char commit SHAs against `repoBaseUrl`, skipping code/links. */
export function autolinkPullRequestReferences(markdown: string, repoBaseUrl?: string): string {
  if (!repoBaseUrl) {
    return markdown;
  }
  const base = repoBaseUrl.replace(/\/+$/, '');
  if (!base) {
    return markdown;
  }
  return markdown
    .split(PROTECTED_SEGMENT)
    .map((segment, index) => {
      if (index % 2 === 1) {
        return segment;
      }
      const withIssues = segment.replace(
        ISSUE_REF_PATTERN,
        (_match, prefix: string, num: string) => `${prefix}[#${num}](${base}/issues/${num})`,
      );
      return withIssues.replace(
        COMMIT_SHA_PATTERN,
        (_match, prefix: string, sha: string) =>
          `${prefix}[\`${sha.slice(0, 7)}\`](${base}/commit/${sha})`,
      );
    })
    .join('');
}

const TASK_LINE_PATTERN = /^([ \t]*(?:>[ \t]*)*(?:[-+*]|\d+[.)])[ \t]+\[)([ xX])(\])/;
const FENCE_TOGGLE = /^[ \t]*(?:\x60{3}|~~~)/;

export function toggleMarkdownTaskItem(
  markdown: string,
  taskIndex: number,
  checked: boolean,
): string {
  if (taskIndex < 0) {
    return markdown;
  }
  const lines = markdown.split('\n');
  let inFence = false;
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (FENCE_TOGGLE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }
    if (TASK_LINE_PATTERN.test(line)) {
      if (seen === taskIndex) {
        lines[i] = line.replace(TASK_LINE_PATTERN, `$1${checked ? 'x' : ' '}$3`);
        return lines.join('\n');
      }
      seen += 1;
    }
  }
  return markdown;
}
