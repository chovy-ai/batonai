import assert from 'node:assert/strict';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { SearchInput } from './search-input';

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

function inputElement(): HTMLInputElement {
  const input = container.querySelector('input[type="search"]');
  assert(input instanceof HTMLInputElement, 'Expected search input');
  return input;
}

describe('SearchInput', () => {
  it.each(['default', 'compact', 'document'] as const)(
    'clears the query and retains focus at %s density',
    (size) => {
      const onClear = vi.fn();

      function Example() {
        const [value, setValue] = useState('构建任务');
        return (
          <TooltipProvider>
            <SearchInput
              size={size}
              aria-label="搜索任务"
              value={value}
              onValueChange={setValue}
              onClear={onClear}
            />
          </TooltipProvider>
        );
      }

      act(() => root.render(<Example />));
      const clearButton = container.querySelector('button[aria-label="清除搜索"]');
      assert(clearButton instanceof HTMLButtonElement, 'Expected clear button');

      act(() => clearButton.click());

      expect(inputElement().value).toBe('');
      expect(document.activeElement).toBe(inputElement());
      expect(onClear).toHaveBeenCalledTimes(1);
      expect(container.querySelector('button[aria-label="清除搜索"]')).toBeNull();
    },
  );

  it('focuses on "/" when shortcut is enabled and ignores other inputs, CSS-hidden, or aria-hidden ancestors', () => {
    function Example() {
      const [value, setValue] = useState('');
      return (
        <TooltipProvider>
          <input type="text" aria-label="其他输入" />
          <SearchInput aria-label="搜索任务" value={value} onValueChange={setValue} shortcut />
        </TooltipProvider>
      );
    }

    act(() => root.render(<Example />));
    expect(container.querySelector('kbd')?.textContent).toBe('/');

    const otherInput = container.querySelector('input[aria-label="其他输入"]');
    assert(otherInput instanceof HTMLInputElement);
    act(() => otherInput.focus());
    act(() => {
      otherInput.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    });
    expect(document.activeElement).toBe(otherInput);

    act(() => otherInput.blur());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    });
    expect(document.activeElement).toBe(inputElement());

    // Hidden via CSS display:none or aria-hidden="true" (modal backdrop) should ignore "/".
    act(() =>
      root.render(
        <TooltipProvider>
          <div style={{ display: 'none' }}>
            <SearchInput aria-label="隐藏搜索" value="" onValueChange={vi.fn()} shortcut />
          </div>
        </TooltipProvider>,
      ),
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    });
    expect(document.activeElement).not.toBe(inputElement());

    act(() =>
      root.render(
        <TooltipProvider>
          <div aria-hidden="true">
            <SearchInput aria-label="遮罩后搜索" value="" onValueChange={vi.fn()} shortcut />
          </div>
        </TooltipProvider>,
      ),
    );
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    });
    expect(document.activeElement).not.toBe(inputElement());
  });

  it('clears on first Escape without bubbling and blurs on second Escape', () => {
    const documentKeyDown = vi.fn();
    document.addEventListener('keydown', documentKeyDown);

    function Example() {
      const [value, setValue] = useState('测试');
      return (
        <TooltipProvider>
          <SearchInput aria-label="搜索任务" value={value} onValueChange={setValue} />
        </TooltipProvider>
      );
    }

    act(() => root.render(<Example />));
    const input = inputElement();
    act(() => input.focus());

    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(input.value).toBe('');
    expect(documentKeyDown).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);

    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(documentKeyDown).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(input);
    document.removeEventListener('keydown', documentKeyDown);
  });

  it('submits on Enter and disables shortcut when disabled', () => {
    const onSubmit = vi.fn();

    act(() =>
      root.render(
        <TooltipProvider>
          <SearchInput
            aria-label="搜索任务"
            value="构建"
            onValueChange={vi.fn()}
            onSubmit={onSubmit}
          />
        </TooltipProvider>,
      ),
    );
    act(() => {
      inputElement().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onSubmit).toHaveBeenCalledWith('构建');

    act(() =>
      root.render(
        <TooltipProvider>
          <SearchInput aria-label="搜索任务" value="" onValueChange={vi.fn()} shortcut disabled />
        </TooltipProvider>,
      ),
    );
    expect(container.querySelector('kbd')).toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    });
    expect(document.activeElement).not.toBe(inputElement());
  });
});
