import assert from 'node:assert/strict';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../../index';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { ConversationApproval } from './conversation-approval';
import { ConversationFileChangeEntry } from './conversation-file-change-entry';
import { ConversationOrigin } from './conversation-origin';
import { ConversationPlanSteps } from './conversation-plan-steps';
import { ConversationToolDetails } from './conversation-tool-details';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  i18n.setLocale('en-US');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  i18n.setLocale('zh-CN');
});
function render(content: ReactNode) {
  act(() => root.render(<TooltipProvider>{content}</TooltipProvider>));
}
function click(selector: string) {
  const button = container.querySelector(selector);
  assert(button instanceof HTMLButtonElement);
  act(() => button.click());
}

describe('Conversation stream interactions', () => {
  it('keeps inline diff expansion separate from opening the Changes panel', () => {
    const onOpen = vi.fn();
    render(
      <ConversationFileChangeEntry
        files={[
          {
            path: 'new.ts',
            kind: 'move',
            movePath: 'renamed.ts',
            diff: '@@ -1 +1 @@\n-before\n+after',
          },
        ]}
        onOpenFile={onOpen}
      />,
    );
    expect(container.querySelector('[aria-label="File changes"]')).toBeNull();
    click('button[aria-expanded]');
    expect(container.textContent).toContain('before');
    expect(container.textContent).toContain('after');
    expect(onOpen).not.toHaveBeenCalled();
    click('button[aria-label]');
    expect(onOpen).toHaveBeenCalledWith('renamed.ts');
    click('button[aria-expanded]');
    expect(
      container.querySelector('[data-slot="conversation-file-disclosure"]')?.hasAttribute('inert'),
    ).toBe(true);
  });
  it('auto-expands failed commands and exposes terminal output without a duplicate generic card', () => {
    render(
      <ConversationToolDetails
        title="Bash"
        command="pnpm test"
        status="failed"
        exitCode={1}
        output="failed check"
      />,
    );
    expect(container.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(
      container.querySelector('[data-slot="conversation-command-output"]')?.textContent,
    ).toContain('Auto-expanded on failure');
    expect(
      container.querySelector('[data-slot="conversation-command-output"]')?.textContent,
    ).toContain('Exit 1');
    expect(container.querySelector('[data-slot="code-block"]')).toBeNull();
    click('button[aria-expanded]');
    const closed = container.querySelector('[data-slot="collapsible-content"]');
    expect(closed?.hasAttribute('inert')).toBe(true);
    expect(closed?.getAttribute('aria-hidden')).toBe('true');
    click('button[aria-expanded]');
    expect(closed?.hasAttribute('inert')).toBe(false);
  });
  it('collapses a streaming thought on completion and preserves Markdown semantics', () => {
    render(
      <ConversationToolDetails
        title="Thinking"
        appearance="reasoning"
        status="in_progress"
        output="A **reasoned** answer"
      />,
    );
    expect(container.querySelector('strong')?.textContent).toBe('reasoned');
    render(
      <ConversationToolDetails
        title="Thought"
        appearance="reasoning"
        status="completed"
        output="A **reasoned** answer"
      />,
    );
    expect(container.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe(
      'false',
    );
  });
  it('keeps a manually expanded thought readable during streaming and after completion', () => {
    const thought = (status: 'in_progress' | 'completed', output: string) => (
      <ConversationToolDetails
        title="Thought"
        appearance="reasoning"
        status={status}
        output={output}
      />
    );
    render(thought('in_progress', 'First line'));
    click('button[aria-expanded]');
    click('button[aria-expanded]');
    render(thought('in_progress', 'First line\n\nMore detail'));
    expect(container.querySelector('.line-clamp-2')).toBeNull();
    render(thought('completed', 'First line\n\nMore detail'));
    expect(container.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(container.textContent).toContain('More detail');
  });
  it('keeps a command manually closed when it fails and exposes full details on demand', () => {
    const command = (status: 'in_progress' | 'failed') => (
      <ConversationToolDetails
        title="Run command"
        anchorId="command-1"
        command={'first line\nsecond line'}
        output="partial output"
        error={status === 'failed' ? 'Check failed' : undefined}
        status={status}
      />
    );
    render(command('in_progress'));
    click('button[aria-expanded]');
    click('button[aria-expanded]');
    render(command('failed'));
    expect(
      container
        .querySelector('[data-conversation-anchor="command-1"]')
        ?.getAttribute('aria-expanded'),
    ).toBe('false');
    click('button[aria-expanded]');
    expect(container.textContent).toContain('Check failed');
    expect(container.textContent).toContain('second line');
    expect(container.querySelector('button[aria-label="Copy command"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Copy output"]')).not.toBeNull();
  });
  it('shows plan step states and handles a later empty snapshot', () => {
    render(<ConversationPlanSteps steps={[{ content: 'Check output', status: 'in_progress' }]} />);
    expect(container.querySelector('ul[aria-label="Plan steps"]')?.textContent).toContain(
      'Check output',
    );
    expect(
      container.querySelector('[data-slot="run-status"][data-status="running"]'),
    ).not.toBeNull();
    render(<ConversationPlanSteps steps={[]} />);
    expect(container.textContent).toBe('Plan cleared');
  });
  it('routes three approval choices independently and disables them while answering', () => {
    const once = vi.fn(),
      session = vi.fn(),
      deny = vi.fn();
    const card = (answering = false) => (
      <ConversationApproval
        title="Allow command?"
        command="git status"
        onApprove={once}
        onApproveSession={session}
        onDecline={deny}
        answering={answering}
      />
    );
    render(card());
    const buttons = [...container.querySelectorAll('button')];
    act(() =>
      buttons.forEach((button) => {
        button.click();
      }),
    );
    expect(once).toHaveBeenCalledOnce();
    expect(session).toHaveBeenCalledOnce();
    expect(deny).toHaveBeenCalledOnce();
    render(card(true));
    expect([...container.querySelectorAll('button')].every((button) => button.disabled)).toBe(true);
  });
  it('opens origin navigation from a single keyboard reachable control', () => {
    const open = vi.fn();
    render(
      <ConversationOrigin
        icon={null}
        label="Forked from"
        title="Parent conversation"
        onOpen={open}
      />,
    );
    expect(container.querySelectorAll('button')).toHaveLength(1);
    click('button');
    expect(open).toHaveBeenCalledOnce();
  });
});

it('keeps compact approvals independently actionable and announces their queue position', () => {
  const approve = vi.fn();
  const decline = vi.fn();
  render(
    <ConversationApproval
      compact
      position="2/3"
      title="Run checks"
      onApprove={approve}
      onDecline={decline}
    />,
  );
  expect(container.textContent).toContain('2/3 · Run checks');
  const [deny, allow] = container.querySelectorAll('button');
  expect(allow?.textContent).toBe('Allow once');
  act(() => allow?.click());
  expect(approve).toHaveBeenCalledOnce();
  expect(decline).not.toHaveBeenCalled();
  act(() => deny?.click());
  expect(decline).toHaveBeenCalledOnce();
});
it('preserves the open action when an observed file has no displayable patch', () => {
  const open = vi.fn();
  render(
    <ConversationFileChangeEntry
      incomplete
      files={[{ path: 'asset.png', evidence: 'Observed · Unconfirmed' }]}
      onOpenFile={open}
    />,
  );
  expect(container.textContent).toContain('Observed · Unconfirmed');
  expect(container.textContent).toContain('No displayable diff');
  expect(container.querySelectorAll('button')).toHaveLength(1);
  click('button');
  expect(open).toHaveBeenCalledWith('asset.png');
  expect(container.querySelector('[aria-expanded]')).toBeNull();
});
