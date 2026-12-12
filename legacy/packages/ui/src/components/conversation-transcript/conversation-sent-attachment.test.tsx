import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConversationReferenceLink } from './conversation-reference-link';
import { ConversationSentAttachment } from './conversation-sent-attachment';

it('keeps media previews actionable and preserves the file name on loading failures', () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  const open = vi.fn();
  act(() =>
    root.render(
      <ConversationSentAttachment
        kind="image"
        name="Capture.png"
        error="Preview unavailable"
        onOpen={open}
      />,
    ),
  );
  const button = node.querySelector('button');
  assert(button);
  expect(button.getAttribute('aria-label')).toContain('Capture.png:');
  expect(button.getAttribute('aria-description')).toBe('Preview unavailable');
  act(() => button.click());
  expect(open).toHaveBeenCalledOnce();
  act(() => root.unmount());
});

it('renders pasted text as text and routes references independently', () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  const openFile = vi.fn(),
    openSession = vi.fn();
  act(() =>
    root.render(
      <>
        <ConversationSentAttachment
          kind="pasted"
          name="Log"
          previewText={'<script>throw 0</script>\nSecond line'}
          meta="6.4k chars"
          onOpen={openFile}
        />
        <ConversationReferenceLink kind="session" label="Previous thread" onOpen={openSession} />
      </>,
    ),
  );
  expect(node.querySelector('script')).toBeNull();
  expect(node.textContent).toContain('Second line');
  expect(node.textContent).toContain('@Previous thread');
  const [file, session] = node.querySelectorAll('button');
  assert(file && session);
  act(() => session.click());
  expect(openSession).toHaveBeenCalledOnce();
  expect(openFile).not.toHaveBeenCalled();
  act(() => file.click());
  expect(openFile).toHaveBeenCalledOnce();
  act(() => root.unmount());
});

it('shows retry when a resolved thumbnail fails to decode and renders a replacement URL', () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  const open = vi.fn();
  const retry = vi.fn();
  const render = (previewUrl: string) =>
    act(() =>
      root.render(
        <ConversationSentAttachment
          kind="image"
          name="Capture.png"
          previewUrl={previewUrl}
          onOpen={open}
          onRetryPreview={retry}
        />,
      ),
    );
  render('blob:broken');
  const image = node.querySelector('img');
  assert(image);
  act(() => image.dispatchEvent(new Event('error')));
  expect(node.querySelector('img')).toBeNull();
  const button = node.querySelector('button');
  assert(button);
  expect(button.getAttribute('aria-label')).toContain('Capture.png:');
  act(() => button.click());
  expect(retry).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  render('blob:replacement');
  expect(node.querySelector('img')?.getAttribute('src')).toBe('blob:replacement');
  act(() => button.click());
  expect(open).toHaveBeenCalledOnce();
  act(() => root.unmount());
});
