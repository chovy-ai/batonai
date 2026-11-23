import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { keyDown, renderUi } from '../../test-support/render-ui';
import { Dialog } from '../dialog/dialog';
import { AlertDialog } from './alert-dialog';

it('dismisses only the confirmation when Escape is pressed during its initial focus', async () => {
  const onDraftOpenChange = vi.fn();
  const onConfirm = vi.fn();

  function Draft() {
    const [confirming, setConfirming] = useState(false);
    return (
      <>
        <Dialog
          title="编辑草稿"
          open
          onOpenChange={(open) => {
            onDraftOpenChange(open);
            setConfirming(!open);
          }}
        >
          <input aria-label="草稿内容" />
        </Dialog>
        <AlertDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="放弃草稿"
          description="草稿内容会被清空。"
          confirmLabel="放弃"
          onConfirm={onConfirm}
        />
      </>
    );
  }

  await renderUi(<Draft />);
  const input = document.querySelector('input');
  expect(document.activeElement).toBe(input);
  const escapeOnCancelFocus = (event: FocusEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest('[role=alertdialog]')) {
      event.target.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    }
  };
  document.addEventListener('focusin', escapeOnCancelFocus);
  try {
    await keyDown(input, 'Escape');
  } finally {
    document.removeEventListener('focusin', escapeOnCancelFocus);
  }

  expect(onDraftOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  expect(onConfirm).not.toHaveBeenCalled();
  expect(document.querySelector('[role=alertdialog]')).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(input));
});
