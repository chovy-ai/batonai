import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailLayout } from './detail-layout';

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

describe('DetailLayout', () => {
  it('keeps the content header beside the full-height inspector', () => {
    act(() =>
      root.render(
        <DetailLayout
          initialWidth={1440}
          headerPlacement="content"
          header={<header data-testid="content-header">智能体</header>}
          defaultInspectorWidth={320}
          inspector={<div>属性内容</div>}
        >
          <p>智能体正文</p>
        </DetailLayout>,
      ),
    );
    const header = container.querySelector('[data-testid=content-header]');
    const body = container.querySelector('[data-slot=detail-body]');
    expect(header?.parentElement).toBe(body?.parentElement);
    expect(header?.parentElement?.querySelector('[data-slot=detail-inspector]')).toBeNull();
    expect(container.querySelector<HTMLElement>('[data-slot=detail-inspector]')?.style.width).toBe(
      '320px',
    );
  });
  it.each(['overlay', 'inline'] as const)(
    'supports keyboard and pointer resizing with %s dividers within 260-420px',
    (inspectorDivider) => {
      const onWidthChange = vi.fn();

      act(() =>
        root.render(
          <DetailLayout
            initialWidth={1280}
            inspectorDivider={inspectorDivider}
            defaultInspectorWidth={300}
            onInspectorWidthChange={onWidthChange}
            inspector={<div>属性内容</div>}
          >
            <p>任务正文</p>
          </DetailLayout>,
        ),
      );

      const handle = container.querySelector<HTMLElement>('[data-slot="inspector-resize-handle"]');
      assert(handle, 'Expected resize handle');
      expect(handle.getAttribute('aria-valuenow')).toBe('300');

      act(() => {
        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      });
      expect(onWidthChange).toHaveBeenCalledWith(316);

      act(() => {
        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      });
      expect(onWidthChange).toHaveBeenLastCalledWith(300);

      act(() => {
        handle.dispatchEvent(new PointerEvent('pointerdown', { clientX: 900, bubbles: true }));
      });
      act(() => {
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 850, bubbles: true }));
      });
      act(() => {
        window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      });
      expect(onWidthChange).toHaveBeenLastCalledWith(350);

      act(() => {
        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      });
      expect(onWidthChange).toHaveBeenLastCalledWith(260);

      act(() => {
        handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      });
      expect(onWidthChange).toHaveBeenLastCalledWith(420);
    },
  );

  it('defaults closed on 768-1199px, opens as an overlay, and closes via global Escape', () => {
    act(() =>
      root.render(
        <DetailLayout initialWidth={960} inspector={<div>属性内容</div>}>
          <p>任务正文</p>
        </DetailLayout>,
      ),
    );

    expect(container.querySelector('[data-slot="detail-inspector-overlay"]')).toBeNull();

    const onOpenChange = vi.fn();
    act(() =>
      root.render(
        <DetailLayout
          initialWidth={960}
          inspectorOpen
          onInspectorOpenChange={onOpenChange}
          inspector={<div>属性内容</div>}
        >
          <p>任务正文</p>
        </DetailLayout>,
      ),
    );

    const overlay = container.querySelector<HTMLElement>('[data-slot="detail-inspector-overlay"]');
    assert(overlay, 'Expected overlay inspector');
    const closeButton = overlay.querySelector<HTMLButtonElement>('button[aria-label="关闭属性"]');
    assert(closeButton, 'Expected close button');
    expect(document.activeElement).toBe(overlay.querySelector('h2'));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('renders the inspector in a right Sheet drawer under 768px', () => {
    act(() =>
      root.render(
        <DetailLayout initialWidth={390} inspectorOpen inspector={<div>属性内容</div>}>
          <p>任务正文</p>
        </DetailLayout>,
      ),
    );

    const sheet = document.querySelector('[data-slot="sheet"]');
    assert(sheet, 'Expected right sheet for compact inspector');
    expect(sheet.textContent).toContain('属性内容');
  });
});
