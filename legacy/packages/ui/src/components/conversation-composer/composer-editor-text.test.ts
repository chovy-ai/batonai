import { $getRoot, createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import { $composerSelection, $setComposerSelection } from './composer-editor-selection';
import { $composerTextMap, $setComposerText } from './composer-editor-text';

function withDraft(value: string, verify: () => void) {
  const editor = createEditor({
    onError: (error) => {
      throw error;
    },
  });
  editor.update(
    () => {
      $setComposerText(value);
      verify();
    },
    { discrete: true },
  );
}

describe('composer Markdown boundary', () => {
  it.each([
    '',
    'hello\nworld\n',
    '中文 😀 @文件.ts',
    'run `pnpm test` then `pnpm lint`',
    'unfinished `code',
    'escaped \\`literal\\`',
    '```ts\nconst a = 1;\n```',
    'single `one` and ``two ticks``',
    'first\n\nlast',
  ])('preserves the exact draft %j', (value) => {
    withDraft(value, () => expect($composerTextMap().value).toBe(value));
  });
  it('renders complete code spans without their Markdown delimiters', () => {
    withDraft('run `pnpm test` now', () => {
      expect($getRoot().getTextContent()).toBe('run pnpm test now');
      expect($composerTextMap().value).toBe('run `pnpm test` now');
    });
  });
  it('leaves template literals inside fenced code untouched', () => {
    const draft = '```ts\nconst name = `hello`;\n```\nUse `pnpm test`';
    withDraft(draft, () => {
      expect($getRoot().getTextContent()).toBe('```ts\nconst name = `hello`;\n```\nUse pnpm test');
      expect($composerTextMap().value).toBe(draft);
    });
  });
  it('maps selection across plain, code, Unicode and line breaks', () => {
    const text = '中文 `pnpm test`\n@文件.ts 😀';
    withDraft(text, () => {
      for (const [start, end] of [
        [0, 2],
        [3, 14],
        [5, 9],
        [15, 21],
        [0, text.length],
        [text.length, text.length],
      ]) {
        $setComposerSelection(start ?? 0, end ?? 0);
        expect($composerSelection($composerTextMap())).toEqual({ start, end });
      }
    });
  });
});
