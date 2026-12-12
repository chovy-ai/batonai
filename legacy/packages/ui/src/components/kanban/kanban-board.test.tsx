import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  KanbanBoard,
  KanbanCard,
  KanbanCardHeader,
  KanbanCardMeta,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnFooter,
  KanbanColumnHeader,
  KanbanColumnSkeleton,
  KanbanDropIndicator,
  KanbanPreviewPanel,
  KanbanQuickAdd,
  KanbanSwimlane,
  KanbanSwimlaneCell,
  KanbanSwimlaneHeader,
  KanbanTaskCard,
} from '../../components';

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

describe('Kanban UI primitives', () => {
  it('collapses and expands a column and hides content and footer while collapsed', () => {
    const onCollapsedChange = vi.fn();
    const container = render(
      <KanbanBoard>
        <KanbanColumn
          columnId="backlog"
          title="待规划"
          count={2}
          onCollapsedChange={onCollapsedChange}
        >
          <KanbanColumnHeader title="待规划" count={2} />
          <KanbanColumnContent>
            <KanbanCard itemId="t1">
              <KanbanCardHeader identifier="BTN-1" />
              <span>卡片标题</span>
              <KanbanCardMeta>元数据</KanbanCardMeta>
            </KanbanCard>
          </KanbanColumnContent>
          <KanbanColumnFooter>
            <span>列尾操作</span>
          </KanbanColumnFooter>
        </KanbanColumn>
      </KanbanBoard>,
    );

    expect(container.querySelector('[data-slot="kanban-column-content"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="kanban-column-footer"]')).not.toBeNull();

    const collapseButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="折叠列：待规划"]',
    );
    expect(collapseButton?.getAttribute('aria-expanded')).toBe('true');

    act(() => {
      collapseButton?.click();
    });

    expect(onCollapsedChange).toHaveBeenCalledWith(true);
    expect(container.querySelector('[data-slot="kanban-column-content"]')).toBeNull();
    expect(container.querySelector('[data-slot="kanban-column-footer"]')).toBeNull();

    const expandButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="展开列：待规划"]',
    );
    expect(expandButton?.getAttribute('aria-expanded')).toBe('false');

    act(() => {
      expandButton?.click();
    });

    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(container.querySelector('[data-slot="kanban-column-content"]')).not.toBeNull();
  });

  it('supports keyboard card movement via Alt+Arrow keys', () => {
    const onKeyboardMove = vi.fn();
    const container = render(
      <KanbanBoard>
        <KanbanColumn columnId="todo" title="待规划">
          <KanbanColumnContent>
            <KanbanCard itemId="task-1" selected onKeyboardMove={onKeyboardMove}>
              <span>任务一</span>
            </KanbanCard>
          </KanbanColumnContent>
        </KanbanColumn>
      </KanbanBoard>,
    );

    const card = container.querySelector<HTMLElement>('[data-slot="kanban-card"]');
    expect(card?.getAttribute('data-selected')).toBe('true');

    act(() => {
      card?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }),
      );
      card?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
      );
      card?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: false, bubbles: true }),
      );
    });

    expect(onKeyboardMove).toHaveBeenNthCalledWith(1, 'right');
    expect(onKeyboardMove).toHaveBeenNthCalledWith(2, 'up');
    expect(onKeyboardMove).toHaveBeenCalledTimes(2);
  });

  it('validates, submits, cancels, and preserves draft on error in KanbanQuickAdd', async () => {
    let shouldFail = false;
    const submitted: string[] = [];
    const onSubmit = vi.fn(async (title: string) => {
      if (shouldFail) {
        throw new Error('网络不可用，请重试。');
      }
      submitted.push(title);
    });

    const container = render(<KanbanQuickAdd onSubmit={onSubmit} />);

    const trigger = container.querySelector<HTMLButtonElement>('[data-slot="kanban-quick-add"]');
    act(() => {
      trigger?.click();
    });

    const form = container.querySelector<HTMLFormElement>('form[data-slot="kanban-quick-add"]');
    expect(form).not.toBeNull();

    // Empty submit shows validation error
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('请输入标题');
    expect(onSubmit).not.toHaveBeenCalled();

    const input = container.querySelector<HTMLInputElement>('input');
    const setInputValue = (value: string) => {
      if (!input) {
        return;
      }
      const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      descriptor?.set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    // Async failure keeps draft and shows server reason
    shouldFail = true;
    act(() => {
      setInputValue('补齐看板测试');
    });
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('网络不可用，请重试。');
    expect(input?.value).toBe('补齐看板测试');

    // Retry succeeds and closes inline form
    shouldFail = false;
    await act(async () => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(submitted).toEqual(['补齐看板测试']);
    expect(container.querySelector('form[data-slot="kanban-quick-add"]')).toBeNull();
  });

  it('toggles swimlanes and renders collapsed column strip in swimlane cells', () => {
    const onExpandColumn = vi.fn();
    const container = render(
      <KanbanBoard layout="swimlanes">
        <KanbanSwimlane swimlaneId="urgent">
          <KanbanSwimlaneHeader title="紧急优先级" count={1} />
          <div>
            <KanbanSwimlaneCell columnId="backlog" collapsed onExpandColumn={onExpandColumn} />
            <KanbanSwimlaneCell columnId="in-progress" isEmpty emptyMessage="空单元格" />
          </div>
        </KanbanSwimlane>
      </KanbanBoard>,
    );

    const collapsedCell = container.querySelector<HTMLButtonElement>(
      '[data-slot="kanban-swimlane-cell"][data-collapsed="true"]',
    );
    expect(collapsedCell).not.toBeNull();
    act(() => {
      collapsedCell?.click();
    });
    expect(onExpandColumn).toHaveBeenCalledTimes(1);

    const toggleLane = container.querySelector<HTMLButtonElement>(
      'button[aria-label="折叠泳道：紧急优先级"]',
    );
    act(() => {
      toggleLane?.click();
    });
    expect(container.querySelectorAll('[data-slot="kanban-swimlane-cell"]')).toHaveLength(0);
  });

  it('renders drop indicator and bounded column skeleton cards', () => {
    const container = render(
      <div>
        <KanbanDropIndicator edge="bottom" />
        <KanbanDropIndicator edge="left" visible={false} />
        <KanbanColumnSkeleton cards={4} />
      </div>,
    );

    const indicators = container.querySelectorAll('[data-slot="kanban-drop-indicator"]');
    expect(indicators).toHaveLength(1);
    expect(indicators[0]?.getAttribute('data-edge')).toBe('bottom');

    const skeleton = container.querySelector('[data-slot="kanban-column-skeleton"]');
    expect(skeleton?.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(4);
  });

  it('rounds the last swimlane cell', () => {
    const container = render(
      <KanbanBoard layout="swimlanes">
        <KanbanSwimlane swimlaneId="last" isLast>
          <KanbanSwimlaneHeader title="常规优先级" count={0} />
          <div>
            <KanbanSwimlaneCell columnId="backlog" isEmpty />
          </div>
        </KanbanSwimlane>
      </KanbanBoard>,
    );

    const cell = container.querySelector('[data-slot="kanban-swimlane-cell"]');
    expect(cell?.classList.contains('rounded-lg')).toBe(true);
  });

  it('supports peek openMode, Cmd+Click full open, and selection checkbox in KanbanTaskCard', () => {
    const onOpen = vi.fn();
    const onPreview = vi.fn();
    const onSelectedChange = vi.fn();
    const container = render(
      <KanbanBoard>
        <KanbanColumn columnId="todo" title="待处理">
          <KanbanColumnContent>
            <KanbanTaskCard
              itemId="task-peek"
              identifier="BAT-101"
              title="支持 Peek 与全页切换"
              openMode="peek"
              onOpen={onOpen}
              onPreview={onPreview}
              onSelectedChange={onSelectedChange}
            />
          </KanbanColumnContent>
        </KanbanColumn>
      </KanbanBoard>,
    );

    const card = container.querySelector<HTMLElement>('[data-slot="kanban-card"]');
    act(() => {
      card?.click();
    });
    expect(onPreview).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();

    act(() => {
      card?.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    });
    expect(onOpen).toHaveBeenCalledTimes(1);

    const checkbox = container.querySelector<HTMLButtonElement>('[data-slot="checkbox"]');
    act(() => {
      checkbox?.click();
    });
    expect(onSelectedChange).toHaveBeenCalledWith(true);
  });

  it('renders labeled full-page action in KanbanPreviewPanel when openLabel is set', () => {
    const onOpen = vi.fn();
    const container = render(
      <div className="relative h-96">
        <KanbanPreviewPanel
          title="执行流组件下沉"
          identifier="BAT-142"
          position={1}
          total={4}
          openLabel="全页打开"
          onNavigate={vi.fn()}
          onOpen={onOpen}
          onClose={vi.fn()}
        />
      </div>,
    );

    const fullPageButton = Array.from(container.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('全页打开'),
    );
    expect(fullPageButton).toBeDefined();
    act(() => {
      fullPageButton?.click();
    });
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
