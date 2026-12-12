import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConversationSideStream } from './conversation-side-stream';

it('keeps quoted context and transcript visible while navigating back to the side list', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const onBack = vi.fn();
  act(() =>
    root.render(
      <ConversationSideStream
        label="Side conversation"
        title="Side · Contrast"
        meta="Side tab"
        backLabel="Back to side list"
        quote="Keep the code surface subtle"
        onBack={onBack}
      >
        <p>Reply in the side conversation</p>
      </ConversationSideStream>,
    ),
  );
  expect(container.querySelector('[data-slot="conversation-side-stream"]')?.className).toContain(
    'bg-background',
  );
  expect(container.querySelector('blockquote')?.textContent).toBe('Keep the code surface subtle');
  expect(container.textContent).toContain('Reply in the side conversation');
  const back = container.querySelector('button[aria-label="Back to side list"]');
  assert(back instanceof HTMLButtonElement);
  act(() => back.click());
  expect(onBack).toHaveBeenCalledOnce();
  act(() => root.unmount());
});
