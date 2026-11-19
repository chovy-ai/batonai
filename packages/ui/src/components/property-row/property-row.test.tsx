import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { PropertyList } from '../property-list/property-list';
import { PropertyRow } from './property-row';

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

describe('PropertyRow', () => {
  it('renders em dash for empty values and updates via Popover editor', () => {
    function Example() {
      const [assignee, setAssignee] = useState<string | undefined>(undefined);
      return (
        <PropertyList title="基本信息">
          <PropertyRow
            label="负责人"
            value={assignee}
            editor={({ close }) => (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAssignee('林晓');
                  close();
                }}
              >
                指派给林晓
              </Button>
            )}
          />
        </PropertyList>
      );
    }

    act(() => root.render(<Example />));
    const trigger = container.querySelector('button');
    assert(trigger, 'Expected editable property trigger');
    expect(trigger.textContent).toContain('—');
    expect(trigger.textContent).toContain('未设置');

    act(() => trigger.click());
    const option = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === '指派给林晓',
    );
    assert(option, 'Expected popover editor option');
    act(() => option.click());

    expect(trigger.textContent).toBe('林晓');
    expect(document.querySelector('[data-slot="popover"]')).toBeNull();
  });

  it('preserves accessible value via aria-labelledby for numbers and ReactNode values', () => {
    act(() =>
      root.render(
        <PropertyList>
          <PropertyRow label="重试次数" value={0} editor={<div>编辑</div>} />
          <PropertyRow label="状态" value={<Badge>进行中</Badge>} editor={<div>编辑</div>} />
        </PropertyList>,
      ),
    );

    const buttons = container.querySelectorAll('button');
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.getAttribute('aria-label')).toBeNull();
      const ids = button.getAttribute('aria-labelledby')?.split(' ') ?? [];
      expect(ids).toHaveLength(2);
    }
    expect(buttons[0]?.textContent).toBe('0');
    expect(buttons[1]?.textContent).toBe('进行中');
  });

  it('renders plain read-only text without an interactive button when readOnly is true', () => {
    act(() =>
      root.render(
        <PropertyList>
          <PropertyRow label="状态" value="进行中" readOnly editor={<div>不应该打开</div>} />
        </PropertyList>,
      ),
    );

    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).toContain('进行中');
  });

  it('renders saving indicator, disabled state, and links inline error via aria-describedby', () => {
    act(() =>
      root.render(
        <PropertyList>
          <PropertyRow
            label="优先级"
            value="高"
            saving
            disabled
            error="保存失败，请重试。"
            editor={<div>编辑</div>}
          />
        </PropertyList>,
      ),
    );

    const button = container.querySelector('button');
    assert(button, 'Expected trigger button');
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-invalid')).toBe('true');

    const error = container.querySelector('[role="alert"]');
    assert(error, 'Expected error alert');
    expect(error.textContent).toBe('保存失败，请重试。');
    expect(button.getAttribute('aria-describedby')).toBe(error.id);
    expect(container.querySelector('[data-slot="spinner"]')).not.toBeNull();
  });
});
