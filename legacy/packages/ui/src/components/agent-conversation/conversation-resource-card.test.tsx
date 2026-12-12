import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversationResourceCard } from './conversation-resource-card';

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

describe('ConversationResourceCard', () => {
  it('renders header and resource items and invokes their selection handlers', () => {
    const onHeader = vi.fn();
    const onChanges = vi.fn();
    const onFiles = vi.fn();
    const onPreview = vi.fn();

    act(() =>
      root.render(
        <ConversationResourceCard
          header={{ title: 'new-multica', onSelect: onHeader }}
          items={[
            { id: 'changes', icon: <span />, label: '变更', meta: '+12 -3', onSelect: onChanges },
            {
              id: 'files',
              icon: <span />,
              label: '文件',
              meta: '未关联',
              disabled: true,
              onSelect: onFiles,
            },
            { id: 'preview', icon: <span />, label: '预览', meta: '打开', onSelect: onPreview },
          ]}
        />,
      ),
    );

    const buttons = [...container.querySelectorAll('button')];
    expect(buttons).toHaveLength(4);
    expect(buttons[0]?.textContent).toContain('new-multica');
    expect(buttons[1]?.textContent).toContain('变更');
    expect(buttons[1]?.textContent).toContain('+12 -3');
    expect(buttons[2]?.disabled).toBe(true);
    expect(buttons[3]?.textContent).toContain('预览');

    act(() => buttons[0]?.click());
    act(() => buttons[1]?.click());
    act(() => buttons[2]?.click());
    act(() => buttons[3]?.click());

    expect(onHeader).toHaveBeenCalledOnce();
    expect(onChanges).toHaveBeenCalledOnce();
    expect(onFiles).not.toHaveBeenCalled();
    expect(onPreview).toHaveBeenCalledOnce();
  });
});
