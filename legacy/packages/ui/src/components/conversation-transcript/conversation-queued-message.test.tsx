import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConversationQueuedMessage } from './conversation-queued-message';
import { ConversationQueuedMessageActions } from './conversation-queued-message-actions';

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it('retains the message DOM node through editing and saving in the original slot', () => {
  act(() => root.render(<ConversationQueuedMessage text="Original message" />));
  const node = container.querySelector('article');
  act(() => root.render(<ConversationQueuedMessage text="Original message" editing />));
  expect(container.querySelector('article')).toBe(node);
  expect(node?.hasAttribute('data-editing')).toBe(true);
  act(() => root.render(<ConversationQueuedMessage text="Updated message" />));
  expect(container.querySelector('article')).toBe(node);
  expect(node?.textContent).toBe('Updated message');
  expect(node?.hasAttribute('data-editing')).toBe(false);
});

it('omits drag and mutation controls from a daemon wake message', () => {
  act(() =>
    root.render(
      <ConversationQueuedMessage
        text="Subtask finished"
        readOnly
        dragHandle={<button type="button">Drag</button>}
        footer={<button type="button">Remove</button>}
        badge="Daemon · Lock"
      />,
    ),
  );
  expect(container.querySelector('button')).toBeNull();
  expect(container.textContent).toContain('Daemon · Lock');
});

it('keeps only cancel available while editing the retained queue node', () => {
  const cancel = vi.fn();
  const mutate = vi.fn();
  act(() =>
    root.render(
      <ConversationQueuedMessageActions
        editing
        timestamp="13:29"
        labels={{
          send: 'Send now',
          edit: 'Edit',
          remove: 'Remove',
          more: 'More',
          editing: 'Editing in the composer',
          cancel: 'Cancel',
        }}
        menu={[]}
        onSend={mutate}
        onEdit={mutate}
        onRemove={mutate}
        onCancel={cancel}
      />,
    ),
  );
  const buttons = container.querySelectorAll('button');
  expect(buttons).toHaveLength(1);
  expect(buttons[0]?.textContent).toBe('Cancel');
  act(() => buttons[0]?.click());
  expect(cancel).toHaveBeenCalledOnce();
  expect(mutate).not.toHaveBeenCalled();
});
