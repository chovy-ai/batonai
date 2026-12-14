import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach } from 'vitest';

const mounted = new Map<HTMLElement, Root>();

afterEach(async () => {
  for (const [container, root] of mounted) {
    await act(async () => root.unmount());
    container.remove();
  }
  mounted.clear();
});

export async function renderUi(element: ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  mounted.set(container, root);
  const rerender = async (node: ReactNode) => act(async () => root.render(node));
  await rerender(element);
  return { container, rerender };
}

export async function clickButton(name: string, scope: ParentNode = document): Promise<void> {
  const button = Array.from(scope.querySelectorAll('button')).find(
    (element) => (element.getAttribute('aria-label') ?? element.textContent?.trim()) === name,
  );
  if (!button) {
    throw new Error(`Button "${name}" not found`);
  }
  await act(async () => button.click());
}

export async function keyDown(element: Element | null, key: string): Promise<void> {
  if (!element) {
    throw new Error(`No event target for ${key}`);
  }
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}
