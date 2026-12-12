import { describe, expect, it } from 'vitest';
import { replaceGithubEmojiShortcodes, toggleMarkdownTaskItem } from './markdown-pr-extensions';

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
});
