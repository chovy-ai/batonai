import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { DurationText } from './duration-text';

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

describe('DurationText', () => {
  it('renders two-level duration and falls back to em-dash for empty values', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <DurationText ms={7_530_000} />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('2 小时 5 分');

    act(() =>
      root.render(
        <TooltipProvider>
          <DurationText ms={0} />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('0 秒');

    act(() =>
      root.render(
        <TooltipProvider>
          <DurationText ms={null} />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('—');
  });
});
