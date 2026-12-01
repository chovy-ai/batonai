import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useConversationListNavigation } from '../../hooks/use-conversation-list-navigation';
import { ConversationSidebarSearch } from '../agent-conversation/conversation-sidebar-search';
import { ConversationListItem } from './conversation-list-item';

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

describe('ConversationListItem', () => {
  it('keeps the current page and separate actions accessible while showing draft and message metadata', () => {
    const select = vi.fn();
    const action = vi.fn();
    act(() =>
      root.render(
        <ConversationListItem
          title="Conversation layout"
          projectName="Conversation UI"
          selected
          unread
          draft
          summary="Draft summary"
          onSelect={select}
          actions={
            <button type="button" onClick={action}>
              Actions
            </button>
          }
        />,
      ),
    );
    const open = container.querySelector<HTMLButtonElement>(
      'button[data-slot="conversation-list-open"]',
    );
    expect(open?.getAttribute('aria-current')).toBe('page');
    expect(open?.textContent).toContain('Conversation layout');
    expect(open?.textContent).toContain('Draft summary');
    expect(open?.querySelector('[data-icon="pencil"]')).not.toBeNull();
    act(() => container.querySelector<HTMLButtonElement>('button:not([data-slot])')?.click());
    expect(action).toHaveBeenCalledOnce();
    expect(select).not.toHaveBeenCalled();
  });

  it('moves focus among visible rows without selecting and lets Escape clear the list search', () => {
    const select = vi.fn();
    const change = vi.fn();
    function Fixture() {
      const keyDown = useConversationListNavigation(change);
      return (
        <section aria-label="Conversation list" onKeyDown={keyDown}>
          <ConversationSidebarSearch value="layout" onValueChange={change} />
          <ConversationListItem title="First" onSelect={select} />
          <div inert>
            <ConversationListItem title="Collapsed" onSelect={select} />
          </div>
          <ConversationListItem title="Last" onSelect={select} />
        </section>
      );
    }
    act(() => root.render(<Fixture />));
    const [first, , last] = container.querySelectorAll<HTMLButtonElement>(
      'button[data-slot="conversation-list-open"]',
    );
    const input = container.querySelector('input');
    const press = (element: Element | null | undefined, key: string) =>
      act(() =>
        element?.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        ),
      );
    press(input, 'ArrowDown');
    expect(document.activeElement).toBe(first);
    press(first, 'j');
    expect(document.activeElement).toBe(last);
    press(last, '/');
    expect(document.activeElement).toBe(input);
    press(input, 'Escape');
    expect(change).toHaveBeenCalledWith('');
    expect(select).not.toHaveBeenCalled();
  });
});
