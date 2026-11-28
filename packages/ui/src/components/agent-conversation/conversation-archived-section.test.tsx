import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationArchivedSection } from './conversation-archived-section';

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

describe('ConversationArchivedSection', () => {
  it('renders a bottom-docked upward disclosure drawer with count and progressive load more', () => {
    const onOpenChange = vi.fn();
    const onLoadMore = vi.fn();

    act(() =>
      root.render(
        <ConversationArchivedSection
          label="Archived"
          count={28}
          open={false}
          docked
          onOpenChange={onOpenChange}
          loadMoreLabel="Show 25 more"
          onLoadMore={onLoadMore}
        >
          <p>Archived item 1</p>
        </ConversationArchivedSection>,
      ),
    );

    const section = container.querySelector('[data-slot="conversation-archived-section"]');
    expect(section?.getAttribute('data-docked')).toBe('true');
    expect(section?.textContent).toContain('Archived');
    expect(section?.textContent).toContain('28');
    expect(section?.textContent).not.toContain('Archived item 1');

    const trigger = container.querySelector<HTMLButtonElement>('button[aria-expanded="false"]');
    expect(trigger).not.toBeNull();
    expect(trigger?.querySelector('svg[data-icon="chevron-right"]')).not.toBeNull();
    act(() => trigger?.click());
    expect(onOpenChange).toHaveBeenCalledWith(true);

    act(() =>
      root.render(
        <ConversationArchivedSection
          label="Archived"
          count={28}
          open
          docked
          onOpenChange={onOpenChange}
          loadMoreLabel="Show 25 more"
          onLoadMore={onLoadMore}
        >
          <p>Archived item 1</p>
        </ConversationArchivedSection>,
      ),
    );

    expect(section?.textContent).toContain('Archived item 1');
    expect(
      container
        .querySelector('button[aria-expanded="true"] svg[data-icon="chevron-right"]')
        ?.getAttribute('class'),
    ).toContain('rotate-90');
    const loadMoreButton = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Show 25 more'),
    );
    expect(loadMoreButton).toBeDefined();
    act(() => loadMoreButton?.click());
    expect(onLoadMore).toHaveBeenCalledOnce();
  });
});
