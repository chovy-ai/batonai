import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { DraftHeroHeadline } from '../composer/draft-hero-headline';
import { PopoverCreateHandle } from '../popover/popover-create-handle';
import { SharedTooltipProvider } from '../shared-tooltip/shared-tooltip-provider';
import { ConversationDetailsPanel } from './conversation-details-panel';
import { ConversationHeader } from './conversation-header';

const HEADER_LABELS = {
  untitled: 'Untitled',
  actions: 'Conversation actions',
  rename: 'Rename',
  fork: 'Fork',
  compact: 'Compact',
  pin: 'Pin',
  unpin: 'Unpin',
  copy: 'Copy',
  copyPath: 'Copy path',
  copyConversationId: 'Copy conversation ID',
  archive: 'Archive',
  delete: 'Delete',
  toggleDetails: 'Toggle details',
  toggleRightPanel: 'Toggle right panel',
  maximizeRightPanel: 'Maximize panel',
  restoreRightPanel: 'Restore panel size',
};

const DETAILS_LABELS = {
  title: 'Details',
  workingDirectory: 'Working directory',
  copyPath: 'Click to copy',
  copiedPath: 'Copied path',
  openInEditor: 'Open in Cursor',
  subtasks: 'Subtasks',
  previousSubtasks: 'Previous subtasks',
  openSubtasks: 'Open subtasks panel',
  tasks: 'Tasks',
  tasksAllDone: 'All done',
  context: 'Context',
  usage: 'Usage',
  usageLimits: 'Usage limits',
  refreshUsage: 'Refresh usage',
  resources: 'Resources & changes',
  noResources: 'No resources yet',
};

describe('ConversationHeader, DraftHeroHeadline, and ConversationDetailsPanel', () => {
  it('renders breadcrumb with project monogram, parent link, inline rename, and controls', async () => {
    const onRename = vi.fn();
    const onNavigateConversation = vi.fn();
    const onToggleDetails = vi.fn();
    const onToggleRightPanel = vi.fn();

    const { container } = await renderUi(
      <SharedTooltipProvider>
        <ConversationHeader
          projectTitle="BatonAI"
          parentConversation={{ id: 'parent-1', title: 'Architecture Review' }}
          title="Migrate UI shell"
          canMutate
          detailsOpen={true}
          rightPanelOpen={false}
          labels={HEADER_LABELS}
          onNavigateConversation={onNavigateConversation}
          onRename={onRename}
          onFork={vi.fn()}
          onCompact={vi.fn()}
          onToggleDetails={onToggleDetails}
          onToggleRightPanel={onToggleRightPanel}
        />
      </SharedTooltipProvider>,
    );

    expect(container.textContent).toContain('BatonAI');
    expect(container.textContent).toContain('Architecture Review');
    expect(container.textContent).toContain('Migrate UI shell');
    expect(container.querySelector('[data-slot="project-monogram"]')?.textContent).toBe('BA');

    const parentBtn = container.querySelector<HTMLButtonElement>(
      'button[aria-label*="Architecture Review"]',
    );
    await act(async () => {
      parentBtn?.click();
    });
    expect(onNavigateConversation).toHaveBeenCalledWith('parent-1');

    const titleBtn = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    await act(async () => {
      titleBtn?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Rename"]');
    expect(input).not.toBeNull();
    if (input) {
      await act(async () => {
        input.value = 'Renamed shell';
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
    }
    expect(onRename).toHaveBeenCalledWith('Renamed shell');

    container.querySelector<HTMLButtonElement>('button[aria-label="Toggle details"]')?.click();
    expect(onToggleDetails).toHaveBeenCalledTimes(1);
  });

  it('renders floating details panel sections including Open in Cursor, relationships, tasks, usage, and clickable resources', async () => {
    const onOpenSubtasks = vi.fn();
    const onOpenInEditor = vi.fn();
    const onOpenResource = vi.fn();
    const onNavigateConversation = vi.fn();

    const { container } = await renderUi(
      <SharedTooltipProvider>
        <ConversationDetailsPanel
          cwd="/workspace/batonai"
          subtaskCount={2}
          waitingSubtaskCount={1}
          subtasks={[
            {
              taskId: 't1',
              targetId: 'sub-1',
              title: 'Audit CSS tokens',
              status: 'waiting_approval',
              waiting: true,
            },
            {
              taskId: 't2',
              targetId: 'sub-2',
              title: 'Lint check',
              status: 'completed',
            },
          ]}
          relatedConversations={[{ id: 'p1', title: 'Initial brainstorm', relation: 'parent' }]}
          todos={[
            { content: 'Fix popover token', status: 'completed' },
            { content: 'Refactor details card', status: 'in_progress' },
          ]}
          usage={{
            usedTokens: 170000,
            limitTokens: 200000,
            plan: 'Pro',
            windows: [{ id: 'w5h', label: '5h window', usedPercent: 85 }],
          }}
          resources={[
            {
              id: 'r1',
              kind: 'change',
              label: 'tokens.css',
              path: 'packages/ui/src/tokens.css',
              badge: 'update',
            },
          ]}
          labels={DETAILS_LABELS}
          onOpenSubtasks={onOpenSubtasks}
          onOpenInEditor={onOpenInEditor}
          onOpenResource={onOpenResource}
          onNavigateConversation={onNavigateConversation}
          onRefreshUsage={vi.fn()}
        />
      </SharedTooltipProvider>,
    );

    expect(container.textContent).toContain('Open in Cursor');
    expect(container.textContent).toContain('Initial brainstorm');
    expect(container.textContent).toContain('Audit CSS tokens');
    expect(container.textContent).toContain('Previous subtasks');
    expect(container.textContent).toContain('1/2');
    expect(container.textContent).toContain('170k / 200k');
    expect(container.textContent).toContain('15%');
    expect(container.textContent).toContain('tokens.css');

    const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((btn) => btn.textContent?.includes('Open in Cursor'))?.click();
    expect(onOpenInEditor).toHaveBeenCalledWith('/workspace/batonai');

    buttons.find((btn) => btn.textContent?.includes('tokens.css'))?.click();
    expect(onOpenResource).toHaveBeenCalledTimes(1);

    buttons.find((btn) => btn.textContent?.includes('Initial brainstorm'))?.click();
    expect(onNavigateConversation).toHaveBeenCalledWith('p1');
  });

  it('supports DraftHeroHeadline zero-project trigger and PopoverCreateHandle details downgrade', async () => {
    const onAddProject = vi.fn();
    const handle = PopoverCreateHandle();

    const { container } = await renderUi(
      <SharedTooltipProvider>
        <div>
          <DraftHeroHeadline
            projects={[]}
            labels={{
              buildInPrefix: 'What should we build in',
              buildInSuffix: '?',
              fallbackHeading: 'What should we build?',
              chooseProject: 'Choose a project',
              searchProjects: 'Search projects…',
              noProjects: 'No matching projects',
              addProject: 'Add folder project',
              addProjectToStartAction: 'Add a project',
              addProjectToStartSuffix: ' to start',
            }}
            onSelectProject={vi.fn()}
            onAddProject={onAddProject}
          />
          <ConversationHeader
            projectTitle="BatonAI"
            title=""
            canMutate={false}
            detailsOpen={false}
            detailsPresentation="popover"
            detailsPopoverHandle={handle}
            rightPanelOpen={false}
            labels={HEADER_LABELS}
            onRename={vi.fn()}
            onFork={vi.fn()}
            onCompact={vi.fn()}
            onToggleDetails={vi.fn()}
            onToggleRightPanel={vi.fn()}
          />
        </div>
      </SharedTooltipProvider>,
    );

    const addBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find((btn) =>
      btn.textContent?.includes('Add a project'),
    );
    expect(addBtn).toBeDefined();
    addBtn?.click();
    expect(onAddProject).toHaveBeenCalledTimes(1);
    expect(container.querySelector('button[aria-label="Toggle details"]')).not.toBeNull();
  });

  it('supports compact tasks row, side chats section, previous subtasks expand, context tick, and empty-card refill control', async () => {
    const onToggleSection = vi.fn();
    const onOpenSideChat = vi.fn();

    const { container } = await renderUi(
      <SharedTooltipProvider>
        <ConversationDetailsPanel
          cwd="/workspace/batonai"
          density="compact"
          subtaskCount={2}
          waitingSubtaskCount={0}
          subtasks={[
            {
              taskId: 't-run',
              targetId: 'sub-run',
              title: 'Run typecheck',
              status: 'running',
              elapsedLabel: '12s',
            },
            {
              taskId: 't-prev',
              targetId: 'sub-prev',
              title: 'Lint failed check',
              status: 'failed',
            },
          ]}
          relatedConversations={[{ id: 's1', title: 'Quick token check', relation: 'side' }]}
          todos={[
            { content: 'Done task', status: 'completed' },
            { content: 'Current task', status: 'in_progress', activeForm: 'Working on task' },
          ]}
          usage={{
            usedTokens: 120000,
            limitTokens: 200000,
            autoCompactThreshold: 160000,
            windows: [{ id: 'w5h', label: '5h window', usedPercent: 30, paceRemainingPercent: 60 }],
          }}
          resources={[]}
          labels={{
            ...DETAILS_LABELS,
            relationships: 'Lineage',
            sideChats: 'Side chats',
          }}
          onOpenSubtasks={vi.fn()}
          onOpenSideChat={onOpenSideChat}
          onRefreshUsage={vi.fn()}
        />
      </SharedTooltipProvider>,
    );

    expect(container.querySelector('[data-density="compact"]')).not.toBeNull();
    expect(container.querySelector('[data-thread-side-chats-panel]')).not.toBeNull();
    expect(container.textContent).toContain('Lineage · 1 running');
    expect(container.textContent).toContain('Working on task');
    expect(container.textContent).toContain('1/2');
    expect(container.textContent).toContain('12s');

    const prevToggle = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.includes('Previous subtasks'),
    );
    await act(async () => {
      prevToggle?.click();
    });
    expect(container.textContent).toContain('Lint failed check');
    expect(container.textContent).toContain('Failed');

    const sideBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.includes('Quick token check'),
    );
    await act(async () => {
      sideBtn?.click();
    });
    expect(onOpenSideChat).toHaveBeenCalledWith('s1', 'Quick token check');

    const { container: emptyContainer } = await renderUi(
      <SharedTooltipProvider>
        <ConversationDetailsPanel
          cwd="/workspace/batonai"
          subtaskCount={0}
          waitingSubtaskCount={0}
          resources={[]}
          visibleSections={{
            workspace: false,
            relationships: false,
            tasks: false,
            context: false,
            limits: false,
            resources: false,
          }}
          labels={DETAILS_LABELS}
          onOpenSubtasks={vi.fn()}
          onRefreshUsage={vi.fn()}
          onToggleSection={onToggleSection}
        />
      </SharedTooltipProvider>,
    );

    expect(emptyContainer.textContent).toContain('Choose what to show');
  });
});
