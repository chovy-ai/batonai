import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SharedTooltipProvider } from './shared-tooltip-provider';
import { SharedTooltipTrigger } from './shared-tooltip-trigger';

describe('SharedTooltipProvider', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('keeps the tooltip open when hovering a trigger instead of closing on provider state updates', () => {
    vi.useFakeTimers();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SharedTooltipProvider>
          <SharedTooltipTrigger label="Connection details">
            <button type="button">Status</button>
          </SharedTooltipTrigger>
        </SharedTooltipProvider>,
      );
    });

    const trigger = container.querySelector('button');
    expect(trigger).not.toBeNull();

    act(() => {
      trigger?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(document.body.textContent).toContain('Connection details');

    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(document.body.textContent).toContain('Connection details');

    act(() => {
      root.unmount();
    });
  });

  it('closes the tooltip when the active trigger unmounts', () => {
    vi.useFakeTimers();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <SharedTooltipProvider>
          <SharedTooltipTrigger label="Ephemeral tip">
            <button type="button">Hover me</button>
          </SharedTooltipTrigger>
        </SharedTooltipProvider>,
      );
    });

    const trigger = container.querySelector('button');
    act(() => {
      trigger?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(document.body.textContent).toContain('Ephemeral tip');

    act(() => {
      root.render(<SharedTooltipProvider>{null}</SharedTooltipProvider>);
    });
    expect(document.body.textContent).not.toContain('Ephemeral tip');

    act(() => {
      root.unmount();
    });
  });
});
