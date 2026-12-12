import { describe, expect, it } from 'vitest';
import {
  autolinkPullRequestReferences,
  formatPullRequestCommentPreview,
  replaceGithubEmojiShortcodes,
  toggleMarkdownTaskItem,
  visiblePullRequestBody,
} from './markdown-pr-extensions';

describe('markdown-pr-extensions', () => {
  it('replaces GitHub emoji aliases outside code spans and fences', () => {
    const input = 'Ship it :rocket: with `:rocket:` and\n```\n:smile:\n```\n:tada:';
    const output = replaceGithubEmojiShortcodes(input);
    expect(output).toContain('Ship it 🚀 with `:rocket:`');
    expect(output).toContain('```\n:smile:\n```');
    expect(output).toContain('🎉');
  });

  it('toggles task list checkboxes by index while skipping fenced code', () => {
    const input = [
      '- [ ] First task',
      '```md',
      '- [ ] Fake task in code',
      '```',
      '- [x] Second task',
    ].join('\n');
    expect(toggleMarkdownTaskItem(input, 0, true)).toContain('- [x] First task');
    expect(toggleMarkdownTaskItem(input, 1, false)).toContain('- [ ] Second task');
    expect(toggleMarkdownTaskItem(input, 1, false)).toContain('- [ ] Fake task in code');
  });

  it('filters HTML-comment-only bodies and formats single-line previews', () => {
    expect(visiblePullRequestBody('<!-- marker only -->\n  ')).toBeNull();
    expect(visiblePullRequestBody('\n  Keep leading spaces\n')).toBe('  Keep leading spaces');
    expect(
      formatPullRequestCommentPreview(
        '<!-- bot -->\n**Great** fix :rocket:\n\n[See docs](https://example.com)',
      ),
    ).toBe('Great fix 🚀 See docs');
  });

  it('autolinks standalone issue numbers and 40-char commit SHAs while skipping code and links', () => {
    const sha = 'a'.repeat(40);
    const shortSha = sha.slice(0, 7);
    const input = [
      'Fixes #42 in ',
      sha,
      ', skip `#99` and [ref #77](https://example.com/#77).',
    ].join('');
    const out = autolinkPullRequestReferences(input, 'https://github.com/chovy-ai/batonai');
    expect(out).toContain('[#42](https://github.com/chovy-ai/batonai/issues/42)');
    expect(out).toContain(
      ['[`', shortSha, '`](https://github.com/chovy-ai/batonai/commit/', sha, ')'].join(''),
    );
    expect(out).toContain('`#99`');
    expect(out).toContain('[ref #77](https://example.com/#77)');
  });
});
