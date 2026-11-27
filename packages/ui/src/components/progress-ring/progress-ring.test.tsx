import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ProgressRing } from '../../components';

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

function render(node: React.ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  roots.push({ root, container });
  return container;
}

afterEach(() => {
  while (roots.length > 0) {
    const entry = roots.pop();
    if (entry) {
      act(() => {
        entry.root.unmount();
      });
      entry.container.remove();
    }
  }
});

describe('ProgressRing', () => {
  it('renders partial and completed states with accessible label and optional count', () => {
    const partial = render(<ProgressRing completed={2} total={5} showText />);
    const partialEl = partial.querySelector('[data-slot="progress-ring"]');
    expect(partialEl?.getAttribute('data-complete')).toBeNull();
    expect(partialEl?.getAttribute('aria-label')).toContain('2');
    expect(partial.textContent).toContain('2/5');

    const complete = render(<ProgressRing completed={4} total={4} density="compact" showText />);
    const completeEl = complete.querySelector('[data-slot="progress-ring"]');
    expect(completeEl?.getAttribute('data-complete')).toBe('true');
    expect(complete.textContent).toContain('4/4');
  });
});
