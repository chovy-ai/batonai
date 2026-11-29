import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Dialog } from './dialog';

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

describe('Dialog', () => {
  it('renders a global viewport-wide backdrop and viewport-centered modal for task dialogs', () => {
    act(() =>
      root.render(
        <Dialog
          open
          title="创建任务"
          backdrop="task"
          width="create-manual"
          hideHeader
          padding="none"
        >
          <div>内容</div>
        </Dialog>,
      ),
    );

    const dialog = document.querySelector<HTMLElement>('[data-slot="dialog"]');
    assert(dialog, 'Expected dialog surface');
    expect(dialog.className).toContain('top-1/2');
    expect(dialog.className).toContain('left-1/2');
    expect(dialog.className).not.toContain('baton-task-modal-center');

    const overlay = dialog.previousElementSibling;
    assert(overlay instanceof HTMLElement, 'Expected backdrop overlay before dialog');
    expect(overlay.className).toContain('fixed');
    expect(overlay.className).toContain('inset-0');
    expect(overlay.className).not.toContain('baton-titlebar-height');
    expect(overlay.className).not.toContain('baton-rail-width');
  });

  it('renders default dialogs with a global viewport backdrop and title header', () => {
    act(() =>
      root.render(
        <Dialog open title="全局弹窗" description="说明文字">
          <div>正文</div>
        </Dialog>,
      ),
    );

    const dialog = document.querySelector<HTMLElement>('[data-slot="dialog"]');
    assert(dialog, 'Expected dialog surface');
    expect(dialog.textContent).toContain('全局弹窗');
    expect(dialog.textContent).toContain('说明文字');

    const overlay = dialog.previousElementSibling;
    assert(overlay instanceof HTMLElement, 'Expected backdrop overlay');
    expect(overlay.className).toContain('fixed');
    expect(overlay.className).toContain('inset-0');
  });
});
