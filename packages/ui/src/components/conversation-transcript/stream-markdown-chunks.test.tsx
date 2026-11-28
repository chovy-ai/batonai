import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { ConversationMarkdown } from './conversation-markdown';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
function render(content: ReactNode) {
  act(() => root.render(<TooltipProvider>{content}</TooltipProvider>));
  return { container, rerender: render };
}

describe('streamed Markdown presentation', () => {
  it('fades only appended text and leaves existing paragraphs readable', () => {
    const { container, rerender } = render(
      <ConversationMarkdown text={'Kept paragraph.\n\nReply'} streaming />,
    );
    rerender(<ConversationMarkdown text={'Kept paragraph.\n\nReply chunk'} streaming />);
    expect(container.querySelectorAll('[data-stream-chunk]')).toHaveLength(1);
    expect(container.querySelector('[data-stream-chunk]')?.textContent).toBe(' chunk');
    expect(container.querySelector('p')?.textContent).toBe('Kept paragraph.');
    rerender(<ConversationMarkdown text={'Kept paragraph.\n\nReply chunk done'} streaming />);
    expect(container.querySelector('[data-stream-chunk]')?.textContent).toBe(' done');
    rerender(<ConversationMarkdown text={'Kept paragraph.\n\nReply chunk done'} />);
    expect(container.querySelector('[data-stream-chunk]')).toBeNull();
    expect(container.textContent).toContain('Reply chunk done');
  });

  it('preserves code, links and replacement responses without animating old content', () => {
    const first = 'Use `pnpm test` and [the docs](https://example.com).\n\n```sh\necho "ok"\n```';
    const { container, rerender } = render(<ConversationMarkdown text={first} streaming />);
    expect(container.querySelector('code [data-stream-chunk],pre [data-stream-chunk]')).toBeNull();
    expect(container.querySelector('code')?.textContent).toBe('pnpm test');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
    expect(container.textContent).toContain('echo "ok"');
    rerender(<ConversationMarkdown text="Replacement response" streaming />);
    expect(container.querySelector('[data-stream-chunk]')).toBeNull();
    expect(container.textContent).toBe('Replacement response');
  });
});
