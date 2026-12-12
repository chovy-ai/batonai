import assert from 'node:assert/strict';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { ConversationDelegationCard } from './conversation-delegation-card';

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

describe('ConversationDelegationCard', () => {
  it('shows provider, title and status, and opens the task on click', () => {
    const onOpen = vi.fn();
    act(() =>
      root.render(
        <TooltipProvider>
          <ConversationDelegationCard
            title="补齐搜索的单测"
            provider="Codex"
            status="pending"
            onOpen={onOpen}
          />
        </TooltipProvider>,
      ),
    );

    const card = container.querySelector('button[data-slot="conversation-delegation-card"]');
    assert(card instanceof HTMLButtonElement, 'Expected an interactive card');
    // The native name includes the visible title and status instead of masking them.
    expect(card.getAttribute('aria-label')).toBeNull();
    expect(card.getAttribute('data-provider')).toBe('Codex');
    expect(card.textContent).toContain('补齐搜索的单测');
    expect(card.querySelector('[data-slot="run-status"]')?.textContent).toBe('等你确认');
    act(() => card.click());
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('renders a static card without an open handler', () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <ConversationDelegationCard title="补齐搜索的单测" provider="Codex" status="completed" />
        </TooltipProvider>,
      ),
    );

    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('article')?.getAttribute('aria-label')).toBe(
      '子任务「补齐搜索的单测」',
    );
  });
});
