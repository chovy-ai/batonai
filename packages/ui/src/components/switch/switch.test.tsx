import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from './switch';

describe('tonal switch', () => {
  it('preserves controlled change and disabled behavior', () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const change = vi.fn();
    try {
      act(() =>
        root.render(
          <Switch
            appearance="tonal"
            aria-label="Enable skill"
            checked={false}
            onCheckedChange={change}
          />,
        ),
      );
      const button = container.querySelector<HTMLButtonElement>('[role="switch"]');
      expect(button?.getAttribute('aria-checked')).toBe('false');
      act(() => button?.click());
      expect(change).toHaveBeenCalledWith(true);
      act(() =>
        root.render(
          <Switch
            appearance="tonal"
            aria-label="Enable skill"
            checked
            disabled
            onCheckedChange={change}
          />,
        ),
      );
      expect(button?.getAttribute('aria-checked')).toBe('true');
      act(() => button?.click());
      expect(change).toHaveBeenCalledTimes(1);
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  });
});
