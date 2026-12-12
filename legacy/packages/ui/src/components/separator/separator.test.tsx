import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { Separator } from './separator';

it('preserves separator orientation and decorative semantics with the subtle tone', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  try {
    act(() => root.render(<Separator tone="subtle" orientation="vertical" decorative={false} />));
    const separator = container.querySelector('[data-slot="separator"]');
    assert(separator);
    expect(separator.getAttribute('role')).toBe('separator');
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
    expect(separator.hasAttribute('tone')).toBe(false);
    act(() => root.render(<Separator tone="subtle" />));
    expect(separator.getAttribute('role')).toBe('none');
    expect(separator.hasAttribute('aria-orientation')).toBe(false);
  } finally {
    act(() => root.unmount());
  }
});
