import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { AssistantCitationChip } from './assistant-citation-chip';
import { AssistantCitationEmbed } from './assistant-citation-embed';
import {
  type AssistantCitation,
  assistantCitationLabel,
  formatCitationsForPrompt,
} from './assistant-citation-types';

const SAMPLE_CITATION: AssistantCitation = {
  id: 'cite-1',
  messageId: 'msg-1',
  text: 'non-invasive highlight ranges',
  start: 10,
  end: 39,
  prefix: 'CSS uses ',
  suffix: ' without touching DOM.',
  comment: 'Confirm fallback behavior',
};

describe('Citation components and prompt formatting (M4.10)', () => {
  it('formats citations cleanly without leaking internal URIs', () => {
    const prompt = formatCitationsForPrompt([SAMPLE_CITATION], 'Please double check.');
    expect(prompt).toContain('> non-invasive highlight ranges');
    expect(prompt).toContain('Confirm fallback behavior');
    expect(prompt).toContain('Please double check.');
    expect(prompt).not.toContain('citation://');
    expect(assistantCitationLabel(SAMPLE_CITATION)).toBe('non-invasive highlight ranges');
  });

  it('renders AssistantCitationEmbed and AssistantCitationChip with jump callbacks', async () => {
    const onJump = vi.fn();
    const { container } = await renderUi(
      <div>
        <AssistantCitationEmbed citation={SAMPLE_CITATION} onJumpToSource={onJump} />
        <AssistantCitationChip citation={SAMPLE_CITATION} onJumpToSource={onJump} />
      </div>,
    );

    expect(container.querySelector('mark')?.textContent).toBe('non-invasive highlight ranges');
    expect(container.textContent).toContain('Confirm fallback behavior');

    const card = container.querySelector<HTMLButtonElement>('[data-citation-card="true"]');
    card?.click();
    expect(onJump).toHaveBeenCalledWith(SAMPLE_CITATION);
  });
});
