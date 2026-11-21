import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConversationLayout } from '../agent-conversation/conversation-layout';
import { ConversationMessage } from './conversation-message';
import { ConversationViewport } from './conversation-viewport';

const renderNote = (id: string) => <ConversationMessage label="注释">{id}</ConversationMessage>;
const notes = ['first-note', 'second-note'];

function render(node: React.ReactNode) {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(node);
  return container;
}

describe('ConversationViewport', () => {
  it('composes caller-owned rows and a caller-owned composer by slot', () => {
    const container = render(
      <ConversationLayout
        transcript={<ConversationViewport itemIds={notes} label="记录" renderItem={renderNote} />}
        composer={<input aria-label="编辑记录" />}
      />,
    );

    expect(container.querySelector('[data-item-id="first-note"] article')?.textContent).toBe(
      'first-note',
    );
    expect(container.querySelector('[data-item-id="second-note"] article')?.textContent).toBe(
      'second-note',
    );
    expect(container.querySelector('input[aria-label="编辑记录"]')).not.toBeNull();
  });

  it('renders an empty-state slot supplied by the caller', () => {
    const container = render(
      <ConversationViewport
        itemIds={[]}
        label="记录"
        empty={<p>等待页面提供记录</p>}
        renderItem={renderNote}
      />,
    );

    expect(container.textContent).toContain('等待页面提供记录');
    expect(container.querySelector('[data-item-id]')).toBeNull();
  });
});
