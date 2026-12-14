import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { MarkdownContent } from './markdown-content';
import { splitMarkdownBlocks } from './markdown-stream-blocks';
import {
  serializeTableToCsv,
  serializeTableToHtml,
  serializeTableToMarkdown,
} from './table-export';

describe('Markdown rendering (M4.1–M4.5)', () => {
  it('splits streaming markdown into top-level blocks without breaking code fences', () => {
    const blocks = splitMarkdownBlocks(
      'First paragraph\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\nTrailing block',
    );
    expect(blocks).toHaveLength(3);
    expect(blocks[1]).toContain('const a = 1;');
    expect(blocks[1]).toContain('const b = 2;');
  });

  it('renders headings with aria-level offset, GFM alerts, details, file links, math, and Diagnostics table', async () => {
    const onOpenLink = vi.fn();
    const md = [
      '# Title',
      '',
      '> [!WARNING]',
      '> Watch out for overflow.',
      '',
      'Open `src/app/index.ts:42` or visit [Docs](https://example.com).',
      '',
      'Inline math $E=mc^2$.',
      '',
      '| Name | Value |',
      '| --- | --- |',
      '| Alpha | 123 |',
      '',
      '<details><summary>More info</summary>Hidden body text</details>',
    ].join('\n');

    const { container } = await renderUi(
      <MarkdownContent text={md} headingLevelOffset={2} cwd="/repo" onOpenLink={onOpenLink} />,
    );

    expect(container.querySelector('h1')?.getAttribute('aria-level')).toBe('3');
    expect(container.querySelector('[data-markdown-callout="warning"]')).toBeTruthy();
    expect(container.querySelector('[data-markdown-math="true"]')).toBeTruthy();
    expect(container.querySelector('[data-slot="markdown-details"]')).toBeTruthy();

    const table = container.querySelector('table');
    expect(table).toBeTruthy();
    if (table) {
      expect(serializeTableToMarkdown(table)).toContain('| Alpha | 123 |');
      expect(serializeTableToCsv(table)).toContain('Alpha,123');
      expect(serializeTableToHtml(table)).toContain('<td>Alpha</td>');
    }

    const fileChip = container.querySelector<HTMLAnchorElement>('.chat-markdown-file-link');
    expect(fileChip).toBeTruthy();
    fileChip?.click();
    expect(onOpenLink).toHaveBeenCalledWith('src/app/index.ts:42', true);
  });
});
