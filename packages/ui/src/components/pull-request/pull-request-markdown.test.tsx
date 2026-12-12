import assert from 'node:assert/strict';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { PullRequestMarkdown } from './pull-request-markdown';

describe('PullRequestMarkdown', () => {
  it('renders GitHub alerts, emoji shortcodes, and interactive task checkboxes', async () => {
    const onToggleTask = vi.fn();
    const { container } = await renderUi(
      <PullRequestMarkdown
        text={['> [!NOTE]', '> Ready :rocket:', '', '- [ ] Add tests', '- [x] Format'].join('\n')}
        onToggleTask={onToggleTask}
      />,
    );
    expect(container.textContent).toContain('Ready 🚀');
    const checkboxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes).toHaveLength(2);
    const first = checkboxes[0];
    assert(first);
    first.click();
    expect(onToggleTask).toHaveBeenCalledWith(0, true);
  });
});
