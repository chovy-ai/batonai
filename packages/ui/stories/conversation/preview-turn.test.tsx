import { TooltipProvider } from '@batonai/ui/components';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ConversationTurn } from './preview-conversation-types';
import { PreviewTurn } from './preview-turn';

const turn: ConversationTurn = {
  id: 'turn',
  status: 'completed',
  elapsedMs: 42_000,
  parts: [
    { id: 'progress', kind: 'reply', markdown: '正在检查结果。' },
    { id: 'final', kind: 'reply', markdown: '检查通过。', final: true },
  ],
};

function renderTurn(snapshot: ConversationTurn) {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <TooltipProvider>
      <PreviewTurn turn={snapshot} disclosures={new Map()} onDisclosureChange={() => {}} />
    </TooltipProvider>,
  );
  return container;
}

describe('PreviewTurn', () => {
  it('keeps the confirmed final reply visible when collapsing earlier replies', () => {
    const container = renderTurn(turn);

    expect(container.querySelector('button[aria-expanded="false"]')?.textContent).toBe(
      '总用时 42 秒',
    );
    expect(container.querySelector('[hidden]')?.textContent).toContain('正在检查结果。');
    expect(container.querySelector('[hidden]')?.textContent).not.toContain('检查通过。');
  });

  it.each([
    { elapsedMs: undefined },
    { elapsedMs: Number.NaN },
    { status: 'running' as const },
    {
      parts: [
        { id: 'progress', kind: 'reply' as const, markdown: '正在检查结果。' },
        { id: 'last', kind: 'reply' as const, markdown: '等待检查完成。' },
      ],
    },
  ] satisfies Partial<ConversationTurn>[])('keeps all replies visible for %o', (override) => {
    const container = renderTurn({ ...turn, ...override });

    expect(container.querySelectorAll('[aria-label="智能体回复"]')).toHaveLength(2);
    expect(container.querySelector('button[aria-controls]')).toBeNull();
    expect(container.querySelector('[hidden]')).toBeNull();
  });
});
