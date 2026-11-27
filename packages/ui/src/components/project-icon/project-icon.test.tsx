import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ProjectIcon, projectToneIndex } from './project-icon';

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];

function render(node: ReactNode): HTMLDivElement {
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
    if (!entry) {
      continue;
    }
    act(() => {
      entry.root.unmount();
    });
    entry.container.remove();
  }
});

describe('ProjectIcon', () => {
  it('renders Tier 1 dashed empty icon for unassigned projects', () => {
    const container = render(<ProjectIcon isDefault monogram="BA" />);
    const icon = container.querySelector('[data-slot="project-icon"]');
    expect(icon?.getAttribute('data-tier')).toBe('empty');
  });

  it.each(['sm', 'compact'] as const)(
    'renders and recovers a failed repository image at %s density',
    (size) => {
      const container = render(
        <ProjectIcon
          monogram="BA"
          size={size}
          colorKey="/Users/demo/batonai"
          iconDataUrl="data:image/png;base64,iVBORw0KGgo="
        />,
      );
      const img = container.querySelector('img');
      expect(img).not.toBeNull();
      expect(container.querySelector('[data-slot="project-icon"]')?.getAttribute('data-tier')).toBe(
        'repo',
      );
      act(() => {
        img?.dispatchEvent(new Event('error'));
      });
      const fallback = container.querySelector('[data-slot="project-icon"]');
      expect(fallback?.getAttribute('data-tier')).toBe('monogram');
      expect(fallback?.textContent).toBe('BA');
    },
  );

  it('assigns identical deterministic tone across worktrees of the same repo', () => {
    const mainTone = projectToneIndex('/Users/demo/new-multica');
    const worktreeTone = projectToneIndex(
      '/Users/demo/new-multica/.claude/worktrees/devin-ui-architecture',
    );
    expect(worktreeTone).toBe(mainTone);
  });
});
