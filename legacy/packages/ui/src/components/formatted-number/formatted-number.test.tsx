import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { FormattedNumber } from './formatted-number';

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

describe('FormattedNumber', () => {
  it('formats default, compact, percent, zero, and nullish values', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <FormattedNumber value={1234} />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('1,234');

    act(() =>
      root.render(
        <TooltipProvider>
          <FormattedNumber value={1234} format="compact" />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('1.2k');

    act(() =>
      root.render(
        <TooltipProvider>
          <FormattedNumber value={0.125} format="percent" />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('12.5%');

    act(() =>
      root.render(
        <TooltipProvider>
          <FormattedNumber value={0} format="compact" />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('0');

    act(() =>
      root.render(
        <TooltipProvider>
          <FormattedNumber value={undefined} format="compact" />
        </TooltipProvider>,
      ),
    );
    expect(container.textContent).toBe('—');
  });
});
