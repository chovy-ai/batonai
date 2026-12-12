import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { AssistantMessageRow } from './assistant-message-row';
import { UserMessageBubble } from './user-message-bubble';

describe('Message and Markdown components', () => {
  it('renders user bubble with paths and assistant markdown with code block and table', async () => {
    const onQuote = vi.fn();
    const { container } = await renderUi(
      <div>
        <UserMessageBubble text="Check this file" paths={[{ path: 'src/app.tsx', kind: 'file' }]} />
        <AssistantMessageRow
          text={'| Col | Val |\n| --- | --- |\n| A | 1 |\n\n```ts\nconst x = 1;\n```'}
          quoteLabel="Quote"
          onQuote={onQuote}
        />
      </div>,
    );

    expect(container.textContent).toContain('src/app.tsx');
    expect(container.querySelector('table')).toBeTruthy();
    expect(container.querySelector('[data-slot="markdown-code-block"]')).toBeTruthy();

    container.querySelector<HTMLButtonElement>('button[aria-label="Quote"]')?.click();
    expect(onQuote).toHaveBeenCalledTimes(1);
  });
});
