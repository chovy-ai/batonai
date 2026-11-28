import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConversationQuestionActions } from './conversation-question-actions';

it('keeps skip available while confirmation is incomplete, and prevents both while answering', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const confirm = vi.fn();
  const skip = vi.fn();
  try {
    for (const busy of [false, true]) {
      act(() =>
        root.render(
          <ConversationQuestionActions
            confirmLabel="Confirm"
            skipLabel="Skip"
            confirmDisabled
            busy={busy}
            onConfirm={confirm}
            onSkip={skip}
          />,
        ),
      );
      const buttons = host.querySelectorAll('button');
      act(() => {
        buttons[0]?.click();
        buttons[1]?.click();
      });
      expect(skip).toHaveBeenCalledTimes(1);
      expect(confirm).not.toHaveBeenCalled();
    }
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
