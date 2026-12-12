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
const CODE_SPAN_OR_FENCE = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g;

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

const TASK_LINE_PATTERN = /^([ \t]*(?:>[ \t]*)*(?:[-+*]|\d+[.)])[ \t]+\[)([ xX])(\])/;
const FENCE_TOGGLE = /^[ \t]*(?:```|~~~)/;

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
