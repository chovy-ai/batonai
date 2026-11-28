import assert from 'node:assert/strict';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { i18n } from '../../index';
import { ConversationComposer } from '../conversation-composer/conversation-composer';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { codeFenceMetadata } from './code-fence-metadata';
import { commandOutputLines } from './command-output-lines';
import { compactToolResult } from './compact-tool-result';
import { ConversationFileDiff } from './conversation-file-diff';
import { ConversationMarkdown } from './conversation-markdown';
import { ConversationMessageText } from './conversation-message-text';
import { ConversationStreamState } from './conversation-stream-state';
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
it('keeps structured input and result in one labelled surface with complete payloads', () => {
  render(
    <ConversationToolDetails
      title="read"
      input={'{\n  "path": "src/main.ts"\n}'}
      output={'first\nsecond\nthird'}
      resultFooter="Completed in 100ms"
      open
    />,
  );
  expect(container.querySelectorAll('[data-slot="conversation-tool-result"]')).toHaveLength(1);
  expect(
    container.querySelector('[data-slot="conversation-tool-result"]')?.getAttribute('aria-label'),
  ).toBe('Result');
  expect(container.querySelector('pre')?.textContent).toBe('first\nsecond\nthird');
  expect(container.querySelector('header code')?.textContent).toBe('{ "path": "src/main.ts" }');
  expect(container.querySelector('footer')?.textContent).toBe('Completed in 100ms');
});
it('colors explicit result states while preserving unknown values and full text', () => {
  const output =
    '"state": "MERGED",\n"status": "error",\n"status": "closed",\n"checks": "all_passed"';
  render(<ConversationToolDetails title="read" output={output} open />);
  const result = container.querySelector('pre');
  expect(result?.textContent).toBe(output);
  expect(result?.querySelector('.text-success-foreground')?.textContent).toContain(
    '"state": "MERGED"',
  );
  expect(result?.querySelector('.text-destructive')?.textContent).toContain('"status": "error"');
  expect(result?.querySelectorAll('span')).toHaveLength(2);
});
it('renders absolute line numbers and highlights the requested line from fence metadata', () => {
  render(
    <ConversationMarkdown
      text={'```typescript title="src/main.ts" start=92 highlight=93\nfirst\nsecond\nthird\n```'}
    />,
  );
  expect(container.querySelector('header')?.textContent).toContain('src/main.ts');
  expect(container.querySelector('[aria-current="location"]')?.textContent).toBe('93second');
  expect(container.querySelectorAll('[data-slot="code-block"]')).toHaveLength(1);
});
it('ignores invalid line metadata and never creates arbitrary attributes', () => {
  expect(codeFenceMetadata('start=-1 highlight=9007199254740992 onclick="bad()"')).toEqual({
    title: undefined,
    startLine: undefined,
    highlightLine: undefined,
  });
});
it('expands a compact running composer on focus and preserves the stop action', () => {
  const stop = vi.fn();
  render(
    <ConversationComposer
      compact
      label="Message"
      value=""
      onValueChange={vi.fn()}
      header={<span>Model settings</span>}
      submitAction={{ label: 'Stop', intent: 'stop', status: 'ready', onActivate: stop }}
    />,
  );
  expect(container.textContent).not.toContain('Model settings');
  const editor = container.querySelector<HTMLElement>('[data-slot=composer-input]');
  assert(editor);
  act(() => editor.focus());
  expect(container.textContent).toContain('Model settings');
  const button = container.querySelector('button[aria-label="Stop"]');
  assert(button instanceof HTMLButtonElement);
  act(() => button.click());
  expect(stop).toHaveBeenCalledOnce();
});

it('exposes loading status and a working recovery action without fake skeleton content', () => {
  render(<ConversationStreamState state="loading" title="Loading conversation" />);
  expect(container.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
    'Loading conversation',
  );
  expect(container.textContent).toBe('');
  const recover = vi.fn();
  render(
    <ConversationStreamState
      state="missing"
      title="Conversation not found"
      actionLabel="Back"
      onAction={recover}
    />,
  );
  act(() => container.querySelector('button')?.click());
  expect(recover).toHaveBeenCalledOnce();
});
it('keeps nested, invalid and string-valued tool results intact while compacting numeric fields', () => {
  const nested = '{"result":{"line":3}}';
  expect(compactToolResult(nested)).toBe(nested);
  expect(compactToolResult('plain result')).toBe('plain result');
  expect(compactToolResult('{"path":"a b.ts","additions":3,"deletions":2}')).toBe(
    '"path": "a b.ts",\n"additions": 3,  "deletions": 2',
  );
});

it('links only attached unambiguous paths and opens the original path', () => {
  const open = vi.fn();
  render(
    <ConversationMessageText
      text="Read main.ts then main.ts.bak and other.ts."
      paths={[{ path: 'src/main.ts' }]}
      onOpenPath={open}
    />,
  );
  const button = container.querySelector('button');
  expect(button?.textContent).toBe('main.ts');
  act(() => button?.click());
  expect(open).toHaveBeenCalledWith('src/main.ts');
  expect(container.textContent).toContain('main.ts.bak');
  render(
    <ConversationMessageText
      text="Read main.ts."
      paths={[{ path: 'src/main.ts' }, { path: 'test/main.ts' }]}
      onOpenPath={open}
    />,
  );
  expect(container.querySelector('p button')).toBeNull();
  expect(container.querySelectorAll('button')).toHaveLength(2);
});
it('preserves all terminal text while styling explicit success and error prefixes', () => {
  const output = '✓ test passed\n--- FAIL: expected result\n  remaining text\n';
  render(<pre>{commandOutputLines(output)}</pre>);
  expect(container.textContent).toBe(output);
  expect(container.querySelector('.text-success-foreground')?.textContent).toBe('✓ test passed\n');
  expect(container.querySelector('.text-destructive')?.textContent).toBe(
    '--- FAIL: expected result\n',
  );
});
it('recognizes Go test results without coloring ordinary ok prose', () => {
  const output = 'ok\tbatonai/issue\t0.42s\nok to continue\n';
  render(<pre>{commandOutputLines(output)}</pre>);
  expect(container.textContent).toBe(output);
  expect(container.querySelector('.text-success-foreground')?.textContent).toBe(
    'ok\tbatonai/issue\t0.42s\n',
  );
  expect(container.querySelectorAll('.text-success-foreground')).toHaveLength(1);
});
it('keeps full hunk count and reveals hidden diff lines on demand', () => {
  const patch =
    '@@ -1,8 +1,8 @@\n' +
    Array.from({ length: 10 }, (_, n) => ` line${n}`).join('\n') +
    '\n@@ -20 +20 @@\n+last';
  render(<ConversationFileDiff patch={patch} />);
  expect(container.textContent).toContain('2 hunks');
  expect(container.textContent).not.toContain('+last');
  const reveal = [...container.querySelectorAll('button')].find((button) =>
    button.textContent?.includes('Show remaining'),
  );
  act(() => reveal?.click());
  expect(container.textContent).toContain('last');
});
