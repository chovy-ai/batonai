import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Table } from './table';
import { TableCell } from './table-cell';
import { TableHead } from './table-head';
import { TableRow } from './table-row';
import { TableRowActions } from './table-row-actions';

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

describe('TableHead sorting and TableRowActions', () => {
  it('renders aria-sort and interactive buttons appropriately across sortable and non-sortable headers', () => {
    const onSortTitle = vi.fn();
    const onSortStatus = vi.fn();

    act(() =>
      root.render(
        <Table aria-label="任务">
          <thead>
            <TableRow>
              <TableHead sort="ascending" onSort={onSortTitle}>
                任务
              </TableHead>
              <TableHead onSort={onSortStatus} sortLabel="按状态排序">
                状态
              </TableHead>
              <TableHead sort="descending">创建时间</TableHead>
              <TableHead sort="none">只读未排序</TableHead>
              <TableHead>备注</TableHead>
            </TableRow>
          </thead>
        </Table>,
      ),
    );

    const headers = [...container.querySelectorAll('th')];
    expect(headers[0]?.getAttribute('aria-sort')).toBe('ascending');
    expect(headers[1]?.getAttribute('aria-sort')).toBe('none');
    expect(headers[2]?.getAttribute('aria-sort')).toBe('descending');
    expect(headers[3]?.getAttribute('aria-sort')).toBeNull();
    expect(headers[4]?.getAttribute('aria-sort')).toBeNull();

    const titleButton = headers[0]?.querySelector('button');
    assert(titleButton, 'Expected sort button for 任务');
    act(() => titleButton.click());
    expect(onSortTitle).toHaveBeenCalledTimes(1);

    const statusButton = headers[1]?.querySelector('button');
    assert(statusButton, 'Expected sort button for 状态');
    expect(statusButton.getAttribute('aria-label')).toBe('按状态排序');
    act(() => statusButton.click());
    expect(onSortStatus).toHaveBeenCalledTimes(1);

    expect(headers[2]?.querySelector('button')).toBeNull();
    expect(headers[2]?.querySelector('svg')).not.toBeNull();
    expect(headers[3]?.querySelector('button')).toBeNull();
    expect(headers[3]?.querySelector('svg')).toBeNull();
    expect(headers[4]?.querySelector('button')).toBeNull();
  });

  it('standardizes alignment and hover/focus/open visibility rules on TableRowActions', () => {
    act(() =>
      root.render(
        <Table aria-label="任务">
          <tbody>
            <TableRow>
              <TableCell>
                <TableRowActions align="start">
                  <span>选择</span>
                </TableRowActions>
              </TableCell>
              <TableCell>
                <TableRowActions>
                  <span>更多</span>
                </TableRowActions>
              </TableCell>
              <TableCell>
                <TableRowActions visible>
                  <span>已选</span>
                </TableRowActions>
              </TableCell>
            </TableRow>
          </tbody>
        </Table>,
      ),
    );

    const actions = [...container.querySelectorAll('[data-slot="table-row-actions"]')];
    expect(actions).toHaveLength(3);
    expect(actions[0]?.className).toContain('inline-flex');
    expect(actions[0]?.className).toContain('pointer-fine:opacity-0');
    expect(actions[0]?.className).toContain(
      'pointer-fine:[[data-slot=table-row]:hover_&]:opacity-100',
    );
    expect(actions[0]?.className).toContain(
      'pointer-fine:[[data-slot=table-row]:focus-within_&]:opacity-100',
    );
    expect(actions[0]?.className).toContain('pointer-fine:has-[[data-state=open]]:opacity-100');
    expect(actions[0]?.className).toContain('pointer-fine:has-[[aria-expanded=true]]:opacity-100');

    expect(actions[1]?.className).toContain('justify-end');
    expect(actions[2]?.className).not.toContain('pointer-fine:opacity-0');
    expect(actions[2]?.getAttribute('data-visible')).toBe('true');
  });
});
