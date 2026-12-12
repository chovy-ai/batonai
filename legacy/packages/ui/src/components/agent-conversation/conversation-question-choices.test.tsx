import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConversationQuestionChoices } from './conversation-question-choices';

it('presents an explicit provider recommendation as a badge while preserving the answer value', () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  const answer = vi.fn();
  const value = 'Compact rows (Recommended)';
  try {
    act(() =>
      root.render(
        <ConversationQuestionChoices
          label="Display"
          options={[{ value, label: value }]}
          selected={[]}
          onToggle={answer}
        />,
      ),
    );
    expect(node.textContent).toContain('Compact rows');
    expect(node.textContent).not.toContain('(Recommended)');
    expect(node.querySelector('.bg-accent-surface')).not.toBeNull();
    act(() => (node.querySelector('[role=radio]') as HTMLButtonElement).click());
    expect(answer).toHaveBeenCalledExactlyOnceWith(value);
  } finally {
    act(() => root.unmount());
  }
});

it.each([false, true])(
  'confirms a selected option with Enter without reselecting it (multi=%s)',
  (multiSelect) => {
    const node = document.createElement('div');
    const root = createRoot(node);
    const answer = vi.fn();
    const confirm = vi.fn();
    try {
      act(() =>
        root.render(
          <ConversationQuestionChoices
            label="Checks"
            options={[{ value: 'lint', label: 'Lint' }]}
            selected={['lint']}
            multiSelect={multiSelect}
            onToggle={answer}
            onConfirm={confirm}
          />,
        ),
      );
      const option = node.querySelector('[role=radio],[role=checkbox]') as HTMLButtonElement;
      act(() =>
        option.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
            isComposing: true,
          }),
        ),
      );
      act(() =>
        option.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            cancelable: true,
            metaKey: true,
          }),
        ),
      );
      expect(confirm).not.toHaveBeenCalled();
      act(() =>
        option.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        ),
      );
      expect(confirm).toHaveBeenCalledOnce();
      expect(answer).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
    }
  },
);

it('shows the nine available number shortcuts and keeps checkbox activation on the current question', () => {
  const node = document.createElement('div');
  const root = createRoot(node);
  const toggle = vi.fn();
  const options = Array.from({ length: 10 }, (_, i) => ({
    label: String(i + 1),
    value: String(i + 1),
  }));
  try {
    act(() =>
      root.render(
        <ConversationQuestionChoices
          label="Checks"
          options={options}
          selected={['2']}
          multiSelect
          showShortcuts
          onToggle={toggle}
        />,
      ),
    );
    expect(Array.from(node.querySelectorAll('kbd'), (key) => key.textContent)).toEqual(
      options.slice(0, 9).map((item) => item.label),
    );
    const check = node.querySelector('[data-option="2"]') as HTMLButtonElement;
    expect(check.getAttribute('aria-checked')).toBe('true');
    act(() =>
      check.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
      ),
    );
    expect(toggle).toHaveBeenCalledExactlyOnceWith('2');
  } finally {
    act(() => root.unmount());
  }
});
