import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageHeader } from './page-header';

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

describe('PageHeader', () => {
  it('renders the default list header with h1 and filters when no scope is provided', () => {
    act(() =>
      root.render(
        <PageHeader
          title="运行记录"
          filters={<span data-test="filters">筛选区</span>}
          actions={<button type="button">新建</button>}
        />,
      ),
    );

    const heading = container.querySelector('h1');
    expect(heading?.textContent).toBe('运行记录');
    expect(container.querySelector('[data-slot="page-header-scope"]')).toBeNull();
    expect(container.querySelector('[data-test="filters"]')?.textContent).toBe('筛选区');
  });

  it('renders a scope switcher dropdown inside h1 and notifies on selection', () => {
    const onValueChange = vi.fn();

    act(() =>
      root.render(
        <PageHeader
          title="全部任务"
          scope={{
            value: 'all',
            label: '切换任务范围',
            options: [
              { value: 'all', label: '全部任务' },
              { value: 'mine', label: '我的任务' },
            ],
            onValueChange,
          }}
        />,
      ),
    );

    const heading = container.querySelector('h1');
    assert(heading, 'Expected h1 landmark');
    const trigger = heading.querySelector<HTMLButtonElement>('[data-slot="page-header-scope"]');
    assert(trigger, 'Expected scope switcher trigger');
    expect(trigger.getAttribute('aria-label')).toBe('切换任务范围：全部任务');

    act(() => {
      trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    });
    const mineOption = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(
      (node) => node.textContent === '我的任务',
    );
    assert(mineOption, 'Expected scope menu option');
    act(() => mineOption.click());
    expect(onValueChange).toHaveBeenCalledWith('mine');
  });

  it('renders the detail breadcrumb variant without h1, supports empty trails, and renders toolbar slot', () => {
    const onNavigate = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());

    act(() =>
      root.render(
        <PageHeader
          variant="detail"
          breadcrumbs={[
            { label: '工作区', href: '#', onClick: onNavigate },
            { label: '任务', href: '#', onClick: onNavigate },
          ]}
          title="检查构建结果"
          currentIcon={<span data-test="avatar" />}
          actions={<button type="button">再次运行</button>}
          toolbar={<span>工具栏内容</span>}
        />,
      ),
    );

    expect(container.querySelector('h1')).toBeNull();
    const nav = container.querySelector('nav[aria-label="页面路径"]');
    assert(nav, 'Expected breadcrumb navigation');
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.textContent).toBe('检查构建结果');
    expect(
      current?.querySelector('[data-test="avatar"]')?.parentElement?.getAttribute('aria-hidden'),
    ).toBe('true');

    const links = [...nav.querySelectorAll('a')];
    expect(links).toHaveLength(2);
    act(() => links[1]?.click());
    expect(onNavigate).toHaveBeenCalledTimes(1);

    const toolbar = container.querySelector('[data-slot="page-header-toolbar"]');
    expect(toolbar?.textContent).toBe('工具栏内容');

    act(() => root.render(<PageHeader variant="detail" breadcrumbs={[]} title="独立详情" />));
    expect(container.querySelector('h1')).toBeNull();
    expect(container.querySelectorAll('nav a')).toHaveLength(0);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('独立详情');
  });
});
