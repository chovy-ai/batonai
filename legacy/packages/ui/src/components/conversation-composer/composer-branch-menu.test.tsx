import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ComposerBranchMenu, type ComposerBranchMenuProps } from './composer-branch-menu';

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
const branches = [
  { name: 'main', worktree: true },
  { name: 'feature', disabled: true },
];
function render(overrides: Partial<ComposerBranchMenuProps> = {}) {
  const props = {
    value: 'main',
    query: '',
    branches,
    baseBranch: 'main',
    hasMore: true,
    onQueryChange: vi.fn(),
    onSelect: vi.fn(),
    onLoadMore: vi.fn(),
    onCreateWorktree: vi.fn(),
    ...overrides,
  };
  act(() => root.render(<ComposerBranchMenu {...props} />));
  return props;
}
it('keeps the selected branch visible and sends only enabled selections to its owner', () => {
  const props = render();
  const options = container.querySelectorAll<HTMLButtonElement>('[role="option"]');
  expect(options[0]?.getAttribute('aria-selected')).toBe('true');
  act(() => {
    options[0]?.click();
    options[1]?.click();
  });
  expect(props.onSelect).toHaveBeenCalledExactlyOnceWith('main');
});
it('delegates pagination and worktree creation without mutating the selected branch', () => {
  const props = render();
  const buttons = container.querySelectorAll<HTMLButtonElement>('button:not([role="option"])');
  act(() => {
    buttons[0]?.click();
    buttons[1]?.click();
  });
  expect(props.onLoadMore).toHaveBeenCalledOnce();
  expect(props.onCreateWorktree).toHaveBeenCalledOnce();
  expect(props.onSelect).not.toHaveBeenCalled();
});
it('reports a read failure in place and blocks mutations while the repository is busy', () => {
  const props = render({ loading: true, error: 'Repository unavailable' });
  expect(container.querySelector('[role="alert"]')?.textContent).toBe('Repository unavailable');
  act(() =>
    container.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
      button.click();
    }),
  );
  expect(props.onLoadMore).not.toHaveBeenCalled();
  expect(props.onCreateWorktree).not.toHaveBeenCalled();
});
