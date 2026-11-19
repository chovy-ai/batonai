import assert from 'node:assert/strict';
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VirtualList, type VirtualListHandle } from './virtual-list';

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

describe('VirtualList', () => {
  it('virtualizes large datasets, exposes scroll handle, and renders footer', () => {
    const handleRef = createRef<VirtualListHandle>();

    act(() =>
      root.render(
        <div className="h-90">
          <VirtualList
            ref={handleRef}
            count={10000}
            label="任务列表"
            initialHeight={360}
            dynamicHeight
            footer={<div data-testid="list-footer">已到底部</div>}
            renderItem={(index) => <div>任务 {index + 1}</div>}
          />
        </div>,
      ),
    );

    const list = container.querySelector('ul[aria-label="任务列表"]');
    assert(list, 'Expected virtualized list element');

    const renderedItems = list.querySelectorAll('li');
    expect(renderedItems.length).toBeGreaterThan(0);
    expect(renderedItems.length).toBeLessThan(40);
    expect(renderedItems[0]?.getAttribute('aria-setsize')).toBe('10000');
    expect(renderedItems[0]?.getAttribute('aria-posinset')).toBe('1');
    expect(container.querySelector('[data-testid="list-footer"]')?.textContent).toBe('已到底部');
    expect(handleRef.current?.getScrollOffset()).toBe(0);

    act(() => handleRef.current?.scrollToOffset(720));
    act(() => handleRef.current?.scrollToIndex(50, { align: 'start', behavior: 'smooth' }));
    expect(handleRef.current).not.toBeNull();
  });

  it('calls onEndReached once per page and resets after leaving the bottom region', () => {
    const onEndReached = vi.fn();

    act(() =>
      root.render(
        <VirtualList
          count={8}
          label="短列表"
          initialHeight={360}
          onEndReached={onEndReached}
          renderItem={(index) => <div>条目 {index}</div>}
        />,
      ),
    );
    expect(onEndReached).toHaveBeenCalledTimes(1);

    // Re-rendering with the same count does not fire again.
    act(() =>
      root.render(
        <VirtualList
          count={8}
          label="短列表"
          initialHeight={360}
          onEndReached={onEndReached}
          renderItem={(index) => <div>条目 {index}</div>}
        />,
      ),
    );
    expect(onEndReached).toHaveBeenCalledTimes(1);

    // Growing beyond the visible window clears the end-reached latch.
    act(() =>
      root.render(
        <VirtualList
          count={100}
          label="短列表"
          initialHeight={360}
          onEndReached={onEndReached}
          renderItem={(index) => <div>条目 {index}</div>}
        />,
      ),
    );
    expect(onEndReached).toHaveBeenCalledTimes(1);

    // Returning to a list whose end is visible triggers onEndReached again.
    act(() =>
      root.render(
        <VirtualList
          count={8}
          label="短列表"
          initialHeight={360}
          onEndReached={onEndReached}
          renderItem={(index) => <div>条目 {index}</div>}
        />,
      ),
    );
    expect(onEndReached).toHaveBeenCalledTimes(2);
  });
});
