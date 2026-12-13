import {
  ConversationDetailsPanel,
  ConversationHeader,
  type DetailsSectionId,
  PopoverCreateHandle,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';

const meta: Meta<typeof ConversationDetailsPanel> = {
  title: 'Workspace/ConversationDetails',
  component: ConversationDetailsPanel,
};

export default meta;

type Story = StoryObj<typeof ConversationDetailsPanel>;

const noop = () => undefined;

const HEADER_LABELS = {
  untitled: 'Untitled',
  actions: 'Actions',
  rename: 'Rename',
  fork: 'Fork',
  compact: 'Compact',
  toggleDetails: 'Toggle details',
  toggleRightPanel: 'Toggle right panel',
};

const DETAILS_LABELS = {
  title: 'Details',
  workingDirectory: 'Working directory',
  copyPath: 'Click to copy',
  copiedPath: 'Copied path',
  openInEditor: 'Open in Cursor',
  relationships: 'Lineage',
  sideChats: 'Side chats',
  parentConversation: 'Parent conversation',
  forkConversation: 'Forked conversation',
  sideConversation: 'Side chat',
  subtasks: 'Subtasks',
  previousSubtasks: 'Previous agents',
  openSubtasks: 'Open subagents in panel',
  waitingBadge: 'Waiting',
  failedCount: '{count} failed',
  tasks: 'Tasks',
  tasksAllDone: 'All done',
  context: 'Context',
  usage: 'Usage',
  usageLimits: 'Usage limits',
  refreshUsage: 'Refresh usage',
  resources: 'Resources & changes',
  noResources: 'No resources yet',
  showMore: 'Show {count} more',
  showLess: 'Show less',
  loadMore: 'Show more',
  customizeSections: 'Show in thread details',
  chooseWhatToShow: 'Choose what to show',
  resetToDefault: 'Reset to default',
};

const FUTURE_RESET = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

export const Default: Story = {
  render: () => {
    const [visibleSections, setVisibleSections] = useState<
      Partial<Record<DetailsSectionId, boolean>>
    >({});

    const handleToggleSection = (section: DetailsSectionId, visible: boolean) => {
      setVisibleSections((prev) => ({ ...prev, [section]: visible }));
    };

    const handleResetSections = () => {
      setVisibleSections({});
    };

    return (
      <div className="relative flex h-[780px] flex-col overflow-hidden rounded-xl border border-border bg-background">
        <ConversationHeader
          projectTitle="batonai"
          title="Align U09 glass details panel"
          canMutate
          detailsOpen={true}
          rightPanelOpen={false}
          labels={HEADER_LABELS}
          onRename={noop}
          onFork={noop}
          onCompact={noop}
          onToggleDetails={noop}
          onToggleRightPanel={noop}
        />
        <div className="relative min-h-0 flex-1 p-6">
          <div className="max-w-md space-y-2 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Inline Floating Glass Details Card</p>
            <p>
              Matches T3 Code&apos;s translucent glass card surface, flat 1px border, Lineage &amp;
              Side chats sections, collapsible Tasks, Context &amp; Usage Limits tick meters, and
              right-click section visibility menu.
            </p>
          </div>
          <ConversationDetailsPanel
            mode="inline"
            open
            cwd="/Users/demo/baton-ai-workspace/batonai-main"
            subtaskCount={4}
            waitingSubtaskCount={1}
            subtasks={[
              {
                taskId: 's1',
                targetId: 't-s1',
                title: 'Inspect diff parser edge cases',
                targetName: 'Reviewer',
                status: 'waiting_approval',
                waiting: true,
              },
              {
                taskId: 's2',
                targetId: 't-s2',
                title: 'Run desktop typecheck',
                targetName: 'Builder',
                status: 'running',
                elapsedLabel: '18s',
              },
              {
                taskId: 's3',
                targetId: 't-s3',
                title: 'Audit CSS tokens',
                status: 'completed',
                elapsedLabel: '42s',
              },
              {
                taskId: 's4',
                targetId: 't-s4',
                title: 'Legacy migration check',
                status: 'failed',
              },
            ]}
            relatedConversations={[
              { id: 'c-parent', title: 'Workspace Redesign Planning', relation: 'parent' },
              { id: 'c-fork', title: 'Alternative Popover Strategy', relation: 'fork' },
              { id: 'c-side', title: 'Quick token naming check', relation: 'side' },
            ]}
            todos={[
              { content: 'Audit T3 ThreadDetails glass tokens', status: 'completed' },
              {
                content: 'Align Lineage, Tasks, and Usage meters',
                status: 'in_progress',
                activeForm: 'Aligning Lineage, Tasks, and Usage meters…',
              },
              { content: 'Verify Light & Dark screenshots', status: 'pending' },
            ]}
            usage={{
              usedTokens: 168000,
              limitTokens: 200000,
              inputTokens: 152400,
              cachedInputTokens: 98200,
              outputTokens: 15600,
              autoCompactThreshold: 175000,
              model: 'claude-sonnet-4-5',
              plan: 'Max Plan',
              windows: [
                {
                  id: 'w5h',
                  label: '5h window',
                  usedPercent: 84,
                  resetsAt: FUTURE_RESET,
                  paceRemainingPercent: 34,
                  paceLabel: 'Ahead of pace · 34% of the window left',
                },
                {
                  id: 'w7d',
                  label: 'Weekly',
                  usedPercent: 93,
                  resetsAt: FUTURE_RESET,
                  paceRemainingPercent: 48,
                  paceLabel: 'Ahead of pace · 48% of the window left',
                },
              ],
            }}
            resources={[
              {
                id: 'r1',
                kind: 'change',
                label: 'packages/ui/src/components/conversation-details/thread-details-card.tsx',
                path: 'packages/ui/src/components/conversation-details/thread-details-card.tsx',
                badge: 'update',
              },
              {
                id: 'r2',
                kind: 'change',
                label:
                  'packages/ui/src/components/conversation-details/details-relationship-icon.tsx',
                path: 'packages/ui/src/components/conversation-details/details-relationship-icon.tsx',
                badge: 'add',
              },
              {
                id: 'r3',
                kind: 'file',
                label: 'architecture-notes.md',
                path: 'docs/architecture-notes.md',
              },
            ]}
            hasMoreResources
            visibleSections={visibleSections}
            labels={DETAILS_LABELS}
            onOpenSubtasks={noop}
            onOpenSubtask={noop}
            onNavigateConversation={noop}
            onOpenSideChat={noop}
            onOpenInEditor={noop}
            onOpenResource={noop}
            onLoadMoreResources={noop}
            onRefreshUsage={noop}
            onToggleSection={handleToggleSection}
            onResetSections={handleResetSections}
          />
        </div>
      </div>
    );
  },
};

export const CompactAndUsageStates: Story = {
  render: () => (
    <div className="grid grid-cols-1 gap-4 bg-background p-4 md:grid-cols-3">
      <ConversationDetailsPanel
        mode="embedded"
        density="compact"
        cwd="/Users/demo/batonai-healthy"
        subtaskCount={0}
        waitingSubtaskCount={0}
        todos={[
          { content: 'Run unit tests', status: 'completed' },
          { content: 'Verify compact density', status: 'in_progress' },
          { content: 'Ship build', status: 'pending' },
        ]}
        usage={{
          usedTokens: 48200,
          limitTokens: 200000,
          autoCompactThreshold: 175000,
          windows: [
            {
              id: 'w5h',
              label: '5h window',
              usedPercent: 28,
              resetsAt: FUTURE_RESET,
              paceRemainingPercent: 64,
            },
            {
              id: 'w7d',
              label: 'Weekly',
              usedPercent: 42,
              resetsAt: FUTURE_RESET,
              paceRemainingPercent: 52,
            },
          ],
        }}
        resources={[{ id: 'r1', kind: 'change', label: 'tokens.css', badge: 'update' }]}
        labels={{ ...DETAILS_LABELS, title: 'Compact healthy details' }}
        onOpenSubtasks={noop}
        onOpenInEditor={noop}
        onOpenResource={noop}
        onRefreshUsage={noop}
      />

      <ConversationDetailsPanel
        mode="embedded"
        cwd="/Users/demo/batonai-warning"
        subtaskCount={2}
        waitingSubtaskCount={0}
        subtasks={[
          {
            taskId: 'prev-1',
            targetId: 't-1',
            title: 'Schema migration audit',
            status: 'completed',
            elapsedLabel: '1m 12s',
          },
          {
            taskId: 'prev-2',
            targetId: 't-2',
            title: 'Browser test check',
            status: 'interrupted',
          },
        ]}
        todos={[
          { content: 'Step one', status: 'completed' },
          { content: 'Step two', status: 'completed' },
        ]}
        usage={{
          usedTokens: 164000,
          limitTokens: 200000,
          autoCompactThreshold: 175000,
          stale: true,
          windows: [{ id: 'w1', label: '5h window', usedPercent: 82 }],
        }}
        resources={[]}
        labels={{ ...DETAILS_LABELS, title: 'Stale warning details' }}
        onOpenSubtasks={noop}
        onRefreshUsage={noop}
      />

      <ConversationDetailsPanel
        mode="embedded"
        cwd="/Users/demo/batonai-error"
        subtaskCount={0}
        waitingSubtaskCount={0}
        usage={{
          usedTokens: 188000,
          limitTokens: 200000,
          autoCompactThreshold: 175000,
          accountUnavailable: true,
          windows: [],
        }}
        resources={[]}
        labels={{ ...DETAILS_LABELS, title: 'Unavailable error details' }}
        onOpenSubtasks={noop}
        onRefreshUsage={noop}
      />
    </div>
  ),
};

export const PopoverAndEmptyRefill: Story = {
  render: () => {
    const [popoverOpen, setPopoverOpen] = useState(true);
    const [popoverHandle] = useState(() => PopoverCreateHandle());
    const headerAnchorRef = useRef<HTMLDivElement | null>(null);
    const [emptySections, setEmptySections] = useState<Partial<Record<DetailsSectionId, boolean>>>({
      workspace: false,
      relationships: false,
      tasks: false,
      context: false,
      limits: false,
      resources: false,
    });

    const handleToggleEmpty = (section: DetailsSectionId, visible: boolean) => {
      setEmptySections((prev) => ({ ...prev, [section]: visible }));
    };

    return (
      <div className="flex flex-wrap items-start gap-6 bg-background p-4">
        <div className="relative h-[460px] w-[480px] overflow-hidden rounded-xl border border-border bg-background">
          <div ref={headerAnchorRef}>
            <ConversationHeader
              projectTitle="batonai"
              title="Narrow viewport Popover mode"
              canMutate
              detailsOpen={popoverOpen}
              detailsPresentation="popover"
              detailsPopoverHandle={popoverHandle}
              rightPanelOpen={false}
              labels={HEADER_LABELS}
              onRename={noop}
              onFork={noop}
              onCompact={noop}
              onToggleDetails={() => setPopoverOpen((value) => !value)}
              onToggleRightPanel={noop}
            />
          </div>
          <div className="p-4 text-sm text-muted-foreground">
            Chat messages behind the popover glass card.
          </div>
          <ConversationDetailsPanel
            mode="popover"
            open={popoverOpen}
            popoverHandle={popoverHandle}
            popoverAnchor={headerAnchorRef}
            onOpenChange={setPopoverOpen}
            cwd="/Users/demo/batonai"
            subtaskCount={1}
            waitingSubtaskCount={0}
            subtasks={[
              {
                taskId: 'pop-1',
                targetId: 't-pop-1',
                title: 'Check responsive layout',
                status: 'running',
                elapsedLabel: '9s',
              },
            ]}
            usage={{
              usedTokens: 54000,
              limitTokens: 200000,
              autoCompactThreshold: 175000,
              windows: [
                {
                  id: 'w5h',
                  label: '5h window',
                  usedPercent: 34,
                  paceRemainingPercent: 72,
                },
              ],
            }}
            resources={[
              { id: 'r1', kind: 'change', label: 'thread-details-card.tsx', badge: 'update' },
            ]}
            labels={DETAILS_LABELS}
            onOpenSubtasks={noop}
            onOpenInEditor={noop}
            onOpenResource={noop}
            onRefreshUsage={noop}
          />
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Empty Card Refill (All Sections Hidden)
          </p>
          <ConversationDetailsPanel
            mode="embedded"
            cwd="/Users/demo/batonai"
            subtaskCount={0}
            waitingSubtaskCount={0}
            resources={[]}
            visibleSections={emptySections}
            labels={{ ...DETAILS_LABELS, title: 'Empty refill details' }}
            onOpenSubtasks={noop}
            onRefreshUsage={noop}
            onToggleSection={handleToggleEmpty}
            onResetSections={() => setEmptySections({})}
          />
        </div>
      </div>
    );
  },
};
