import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { ConversationDetailsPanel } from './conversation-details-panel';
import { ConversationHeader } from './conversation-header';

describe('ConversationHeader and ConversationDetailsPanel', () => {
  it('renders header toggles and details sections', async () => {
    const onOpenSubtasks = vi.fn();
    const onToggleDetails = vi.fn();
    const onToggleRightPanel = vi.fn();

    const { container } = await renderUi(
      <div>
        <ConversationHeader
          projectTitle="BatonAI"
          title="Migrate UI shell"
          canMutate
          detailsOpen={true}
          rightPanelOpen={false}
          labels={{
            untitled: 'Untitled',
            actions: 'Conversation actions',
            rename: 'Rename',
            fork: 'Fork',
            compact: 'Compact',
            toggleDetails: 'Toggle details',
            toggleRightPanel: 'Toggle right panel',
          }}
          onRename={vi.fn()}
          onFork={vi.fn()}
          onCompact={vi.fn()}
          onToggleDetails={onToggleDetails}
          onToggleRightPanel={onToggleRightPanel}
        />
        <ConversationDetailsPanel
          cwd="/workspace/batonai"
          subtaskCount={2}
          waitingSubtaskCount={1}
          usage={{ usedTokens: 24000, limitTokens: 200000, windows: [] }}
          resources={[{ id: 'r1', kind: 'change', label: 'tokens.css', badge: 'update' }]}
          labels={{
            title: 'Details',
            workingDirectory: 'Working directory',
            subtasks: 'Subtasks',
            openSubtasks: 'Open subtasks panel',
            usage: 'Usage',
            refreshUsage: 'Refresh usage',
            resources: 'Resources & changes',
            noResources: 'No resources yet',
          }}
          onOpenSubtasks={onOpenSubtasks}
          onRefreshUsage={vi.fn()}
        />
      </div>,
    );

    expect(container.textContent).toContain('Migrate UI shell');
    expect(container.textContent).toContain('24.0k');
    expect(container.textContent).toContain('tokens.css');

    container.querySelector<HTMLButtonElement>('button[aria-label="Toggle details"]')?.click();
    expect(onToggleDetails).toHaveBeenCalledTimes(1);

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Open subtasks panel'))?.click();
    expect(onOpenSubtasks).toHaveBeenCalledTimes(1);
  });
});
