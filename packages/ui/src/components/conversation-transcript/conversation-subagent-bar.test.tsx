import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConversationSubagentBar } from './conversation-subagent-bar';

it('exposes only the parent navigation action for a read-only delegated run', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const onOpenParent = vi.fn();
  act(() =>
    root.render(
      <ConversationSubagentBar
        icon="C"
        model="Claude Sonnet 4.6"
        effort="High"
        status="Completed · 19s"
        parentLabel="Open parent"
        onOpenParent={onOpenParent}
      />,
    ),
  );
  expect(container.querySelector('input, textarea, [contenteditable]')).toBeNull();
  expect(container.querySelectorAll('button')).toHaveLength(1);
  const parent = container.querySelector('button');
  assert(parent);
  act(() => parent.click());
  expect(onOpenParent).toHaveBeenCalledOnce();
  act(() => root.unmount());
});
