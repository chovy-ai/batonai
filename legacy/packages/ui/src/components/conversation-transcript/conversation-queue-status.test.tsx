import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConversationQueueStatus } from './conversation-queue-status';

it('keeps save and cancellation independent while exposing the active edit to assistive technology', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const save = vi.fn();
  const cancel = vi.fn();
  act(() =>
    root.render(
      <ConversationQueueStatus
        kind="editing"
        title="Editing #2"
        description="Updates the original slot"
        actionLabel="Save"
        onAction={save}
        cancelLabel="Cancel"
        onCancel={cancel}
      />,
    ),
  );
  expect(container.querySelector('[role=status]')?.textContent).toContain('Editing #2');
  const [cancelButton, saveButton] = container.querySelectorAll('button');
  assert(cancelButton && saveButton);
  act(() => cancelButton.click());
  expect(cancel).toHaveBeenCalledOnce();
  expect(save).not.toHaveBeenCalled();
  act(() => saveButton.click());
  expect(save).toHaveBeenCalledOnce();
  act(() => root.unmount());
});

it('prevents resume while a queued submission is switching to the foreground', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const resume = vi.fn();
  act(() =>
    root.render(
      <ConversationQueueStatus
        kind="paused"
        title="Queue paused"
        actionLabel="Resume"
        onAction={resume}
        disabled
      />,
    ),
  );
  const button = container.querySelector('button');
  assert(button);
  expect(button.disabled).toBe(true);
  act(() => button.click());
  expect(resume).not.toHaveBeenCalled();
  act(() => root.unmount());
});
