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

  it('omits empty bubble for image-only messages and renders standalone file cards above bubble', async () => {
    const { container } = await renderUi(
      <div>
        <UserMessageBubble
          text=""
          attachments={[
            { id: 'img-1', name: 'shot1.png', isImage: true, url: 'data:image/png;base64,a' },
            { id: 'img-2', name: 'shot2.png', isImage: true, url: 'data:image/png;base64,b' },
            { id: 'img-3', name: 'shot3.png', isImage: true, url: 'data:image/png;base64,c' },
          ]}
        />
        <UserMessageBubble
          text="See attached report"
          steered
          attachments={[
            { id: 'f-1', name: 'report.pdf', isImage: false, sizeBytes: 24576, url: '/files/f-1' },
          ]}
        />
      </div>,
    );

    expect(container.querySelectorAll('[data-user-message-bubble]').length).toBe(1);
    expect(container.querySelector('[data-slot="user-message-collage"]')?.className).toContain(
      'grid-cols-[3fr_2fr]',
    );
    expect(container.querySelector('[data-slot="user-file-card"]')?.textContent).toContain(
      'report.pdf',
    );
    expect(container.querySelector('[data-user-message-intent="steer"]')).not.toBeNull();
  });
});
