import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../button/button';
import { Banner } from './banner';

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

describe('Banner', () => {
  it('uses role="alert" for destructive banners and renders actions', () => {
    const onRetry = vi.fn();

    act(() =>
      root.render(
        <Banner
          variant="destructive"
          title="无法连接本地服务"
          description="检查它是否已启动，然后重试。"
          action={
            <Button size="sm" variant="outline" onClick={onRetry}>
              重新连接
            </Button>
          }
        />,
      ),
    );

    const alert = container.querySelector('[role="alert"]');
    assert(alert, 'Expected alert live region');
    expect(alert.textContent).toContain('无法连接本地服务');
    expect(container.querySelector('button[aria-label="关闭提示"]')).toBeNull();

    const retryButton = container.querySelector('button');
    assert(retryButton, 'Expected retry action');
    act(() => retryButton.click());
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows a spinner while loading and supports optional dismissal', () => {
    const onDismiss = vi.fn();

    act(() =>
      root.render(<Banner variant="info" loading title="正在重新连接…" onDismiss={onDismiss} />),
    );

    expect(container.querySelector('[role="status"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="spinner"]')).not.toBeNull();

    const dismissButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="关闭提示"]',
    );
    assert(dismissButton, 'Expected dismiss button');
    act(() => dismissButton.click());
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
