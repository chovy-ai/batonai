import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConversationLayout } from '../agent-conversation/conversation-layout';
import { ConversationMessage } from './conversation-message';
import { findReadingAnchor, resolveReadingAnchor } from './conversation-turn-position';
import { ConversationViewport } from './conversation-viewport';

const renderNote = (id: string) => <ConversationMessage label="注释">{id}</ConversationMessage>;
const notes = ['first-note', 'second-note'];

function render(node: React.ReactNode) {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(node);
  return container;
}

describe('ConversationViewport', () => {
  it('recovers a remounted activity anchor within the same turn', () => {
    const container = render(
      <ol>
        <li data-item-id="turn">
          <button type="button" data-conversation-anchor="read:2">
            Read
          </button>
        </li>
        <li data-item-id="other-turn">
          <button type="button" data-conversation-anchor="read:2">
            Other read
          </button>
        </li>
      </ol>,
    );
    const list = container.querySelector('ol');
    const trigger = list?.querySelector('button');
    expect.assert(list && trigger);
    const anchor = findReadingAnchor(list, 0, trigger, true);
    expect.assert(anchor);
    trigger.remove();
    expect(resolveReadingAnchor(list, anchor)).toBeUndefined();

    const group = document.createElement('div');
    const replacement = trigger.cloneNode(true);
    group.append(replacement);
    anchor.row.append(group);
    expect(resolveReadingAnchor(list, anchor)).toEqual({ ...anchor, element: replacement });
    group.inert = true;
    expect(resolveReadingAnchor(list, anchor)).toBeUndefined();
  });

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
