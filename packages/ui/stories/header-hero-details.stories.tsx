import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';
import { Button } from '../src/components/button/button';
import {
  DraftHeroHeadline,
  type DraftHeroProjectOption,
} from '../src/components/composer/draft-hero-headline';
import {
  ConversationDetailsPanel,
  type DetailsSectionId,
} from '../src/components/conversation-details/conversation-details-panel';
import { ConversationHeader } from '../src/components/conversation-details/conversation-header';
import { ConversationHeaderDeleteDialog } from '../src/components/conversation-details/conversation-header-delete-dialog';
import { Empty } from '../src/components/empty/empty';
import { EmptyDescription } from '../src/components/empty/empty-description';
import { EmptyHeader } from '../src/components/empty/empty-header';
import { EmptyTitle } from '../src/components/empty/empty-title';
import { PopoverCreateHandle } from '../src/components/popover/popover-create-handle';
import { SharedTooltipProvider } from '../src/components/shared-tooltip/shared-tooltip-provider';
import { AnchoredToastProvider } from '../src/components/toast/anchored-toast-provider';
import { useDraftHeroLayoutTransition } from '../src/hooks/use-draft-hero-layout-transition';
import { Plus } from '../src/icons';

const meta = {
  title: 'Workspace/HeaderHeroDetails',
  decorators: [
    (Story) => (
      <SharedTooltipProvider>
        <AnchoredToastProvider>
          <Story />
        </AnchoredToastProvider>
      </SharedTooltipProvider>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => undefined;

const SAMPLE_ICON_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="royalblue"/><path d="M7 12h10M12 7v10" stroke="white" stroke-width="2.2" stroke-linecap="round"/></svg>',
  );

const HEADER_LABELS = {
  untitled: 'New conversation',
  actions: 'Conversation actions',
  titleActions: 'Conversation actions for {title}',
  newInProject: 'New conversation in {project}',
  openParentConversation: 'Open parent conversation: {title}',
  emptyTitleWarning: 'Conversation title cannot be empty',
  pin: 'Pin conversation',
  unpin: 'Unpin conversation',
  rename: 'Rename',
  fork: 'Fork conversation',
  compact: 'Compact context',
  copy: 'Copy',
  copyPath: 'Copy path',
  copyConversationId: 'Copy conversation ID',
  copied: 'Copied to clipboard',
  archive: 'Archive conversation',
  restore: 'Restore conversation',
  delete: 'Delete conversation',
  deleteConfirmTitle: 'Delete conversation?',
  deleteConfirmDescription: 'This permanently removes the conversation and its local history.',
  cancel: 'Cancel',
  toggleDetails: 'Toggle details panel',
  toggleRightPanel: 'Toggle right panel',
  rightPanelUnavailable: 'Right panel is unavailable',
  maximizeRightPanel: 'Maximize panel',
  restoreRightPanel: 'Restore panel size',
};

const HERO_LABELS = {
  buildInPrefix: 'What should we build in',
  buildInSuffix: '?',
  buildInTemplate: 'What should we build in {project}?',
  fallbackHeading: 'What should we build?',
  chooseProject: 'Choose a project',
  chooseProjectToStartPrefix: '',
  chooseProjectToStartSuffix: ' to start',
  searchProjects: 'Search projects…',
  noProjects: 'No matching projects',
  addProject: 'Add folder project',
  addProjectToStartPrefix: '',
  addProjectToStartAction: 'Add a project',
  addProjectToStartSuffix: ' to start',
  pinProject: 'Pin {name}',
  unpinProject: 'Unpin {name}',
};

const DETAILS_LABELS = {
  title: 'Details',
  workingDirectory: 'Working directory',
  copyPath: 'Click to copy path',
  copiedPath: 'Copied path',
  openInEditor: 'Open in Cursor',
  relationships: 'Relationships & subtasks',
  parentConversation: 'Parent conversation',
  forkConversation: 'Forked conversation',
  sideConversation: 'Side chat',
  subtasks: 'Subtasks',
  previousSubtasks: 'Previous subtasks',
  openSubtasks: 'Open subtasks in right panel',
  waitingBadge: 'Waiting',
  failedCount: '{count} failed',
  tasks: 'Tasks',
  tasksAllDone: 'All done',
  context: 'Context',
  contextUsedPercent: 'Context: {used}% used',
  contextTokensDetail: '{used} of {limit} tokens',
  usage: 'Usage & context',
  usageLimits: 'Usage limits',
  usageLeft: '{left}% left',
  usageResetsIn: 'Resets in {reset}',
  usageStale: 'Stale data — click to refresh',
  usageUnavailable: 'Unavailable',
  usageUnavailableHint: 'Account usage limits are currently unavailable.',
  refreshUsage: 'Refresh usage',
  resources: 'Resources & changes',
  noResources: 'No resources or file changes yet',
  showMore: 'Show {count} more',
  showLess: 'Show less',
  customizeSections: 'Visible sections',
};

const SAMPLE_PROJECTS: readonly DraftHeroProjectOption[] = [
  { id: 'p1', title: 'batonai', path: '/Users/demo/batonai', pinned: true },
  {
    id: 'p2',
    title: 'design-system-core',
    path: '/Users/demo/design-system-core',
    iconDataUrl: SAMPLE_ICON_DATA_URL,
  },
  {
    id: 'p3',
    title: 'enterprise-distributed-telemetry-platform-v2',
    path: '/Users/demo/enterprise-distributed-telemetry-platform-v2',
  },
];

export const ChatHeaderVariants: Story = {
  render: () => {
    const [title, setTitle] = useState('Align header breadcrumb, title menu, and inline rename');
    const [pinned, setPinned] = useState(false);
    const [detailsOpen, setDetailsOpen] = useState(true);
    const [rightOpen, setRightOpen] = useState(true);
    const [maximized, setMaximized] = useState(false);

    return (
      <div className="flex flex-col gap-6 bg-background p-4">
        <article className="overflow-hidden rounded-xl border border-border">
          <ConversationHeader
            projectTitle="batonai-workspace"
            parentConversation={{ id: 'parent-1', title: 'Initial Architecture Audit' }}
            title={title}
            canMutate
            pinned={pinned}
            cwd="/Users/demo/batonai-workspace"
            conversationId="conv-9f8e7d6c"
            detailsOpen={detailsOpen}
            rightPanelOpen={rightOpen}
            rightPanelMaximized={maximized}
            labels={{ ...HEADER_LABELS, actions: 'Full conversation breadcrumb' }}
            onNewInProject={noop}
            onNavigateConversation={noop}
            onRename={setTitle}
            onFork={noop}
            onCompact={noop}
            onTogglePin={() => setPinned((value) => !value)}
            onToggleArchive={noop}
            onDelete={noop}
            onToggleDetails={() => setDetailsOpen((value) => !value)}
            onToggleRightPanel={() => setRightOpen((value) => !value)}
            onToggleRightPanelMaximized={() => setMaximized((value) => !value)}
          />
        </article>

        <article className="w-[460px] overflow-hidden rounded-xl border border-border">
          <ConversationHeader
            projectTitle="very-long-monorepo-workspace-name"
            projectIconDataUrl={SAMPLE_ICON_DATA_URL}
            parentConversation={{
              id: 'parent-2',
              title: 'Parent thread that collapses cleanly to ellipsis',
            }}
            title="Narrow container breadcrumb truncation state"
            canMutate
            detailsOpen={false}
            rightPanelOpen={false}
            labels={{ ...HEADER_LABELS, actions: 'Narrow conversation breadcrumb' }}
            onNewInProject={noop}
            onNavigateConversation={noop}
            onRename={noop}
            onFork={noop}
            onCompact={noop}
            onToggleDetails={noop}
            onToggleRightPanel={noop}
          />
        </article>

        <article className="overflow-hidden rounded-xl border border-border">
          <ConversationHeader
            projectTitle="星际平台"
            title=""
            canMutate={false}
            detailsOpen={false}
            rightPanelOpen={false}
            rightPanelAvailable={false}
            labels={{ ...HEADER_LABELS, actions: 'Read-only conversation breadcrumb' }}
            onRename={noop}
            onFork={noop}
            onCompact={noop}
            onToggleDetails={noop}
            onToggleRightPanel={noop}
          />
        </article>
      </div>
    );
  },
};

export const ChatHeaderMenuAndDialog: Story = {
  render: () => {
    const [title, setTitle] = useState('Refactor workspace breadcrumb and action menu');
    const [pinned, setPinned] = useState(true);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

    return (
      <div className="flex min-h-[420px] flex-col gap-6 bg-background p-4">
        <article className="overflow-hidden rounded-xl border border-border">
          <ConversationHeader
            projectTitle="t3code"
            parentConversation={{ id: 'parent-1', title: 'UI Parity Plan' }}
            title={title}
            canMutate
            pinned={pinned}
            cwd="/Users/demo/t3code"
            conversationId="conv-2026-u08"
            detailsOpen={false}
            rightPanelOpen={false}
            labels={{ ...HEADER_LABELS, actions: 'Interactive conversation header' }}
            onNewInProject={noop}
            onNavigateConversation={noop}
            onRename={setTitle}
            onFork={noop}
            onCompact={noop}
            onTogglePin={() => setPinned((value) => !value)}
            onToggleArchive={noop}
            onDelete={noop}
            onToggleDetails={noop}
            onToggleRightPanel={noop}
          />
        </article>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            data-open-delete-dialog=""
            onClick={() => setDeleteDialogOpen(true)}
          >
            Preview delete dialog
          </Button>
        </div>
        <ConversationHeaderDeleteDialog
          open={deleteDialogOpen}
          labels={HEADER_LABELS}
          onOpenChange={setDeleteDialogOpen}
          onConfirm={() => setDeleteDialogOpen(false)}
        />
      </div>
    );
  },
};

export const NoProjectsEmptyHero: Story = {
  render: () => (
    <div className="surface-grain flex h-[560px] flex-col overflow-hidden bg-background">
      <ConversationHeader
        title=""
        showTitle={false}
        canMutate={false}
        detailsOpen={false}
        showDetailsControl={false}
        showRightPanelControl={false}
        rightPanelOpen={false}
        labels={HEADER_LABELS}
        onRename={noop}
        onFork={noop}
        onCompact={noop}
        onToggleDetails={noop}
        onToggleRightPanel={noop}
      />
      <Empty size="hero" className="flex-1">
        <div className="w-full max-w-lg px-8 py-12">
          <EmptyHeader className="max-w-none">
            <EmptyTitle>What should we work on?</EmptyTitle>
            <EmptyDescription>Add a project to start your first conversation.</EmptyDescription>
            <div className="mt-6 flex justify-center gap-2">
              <Button size="sm" onClick={noop}>
                <Plus className="size-4" />
                Add project
              </Button>
            </div>
          </EmptyHeader>
        </div>
      </Empty>
    </div>
  ),
};

export const DraftHeroStates: Story = {
  render: () => {
    const [projects, setProjects] = useState<readonly DraftHeroProjectOption[]>(SAMPLE_PROJECTS);
    const [activeId, setActiveId] = useState('p1');
    const [isDraft, setIsDraft] = useState(true);
    const { transitionGroupRef, composerAnchorRef, captureComposerRect } =
      useDraftHeroLayoutTransition(isDraft, true);

    const activeProject = projects.find((item) => item.id === activeId) ?? projects[0];
    const togglePin = (projectId: string) => {
      setProjects((prev) =>
        prev.map((item) => (item.id === projectId ? { ...item, pinned: !item.pinned } : item)),
      );
    };

    return (
      <div className="flex flex-col gap-8 bg-background p-6">
        <div className="rounded-xl border border-border p-8">
          <DraftHeroHeadline
            activeProject={activeProject}
            projects={projects}
            labels={HERO_LABELS}
            onSelectProject={(project) => setActiveId(project.id)}
            onAddProject={noop}
            onTogglePinProject={togglePin}
          />
        </div>

        <div className="w-[460px] rounded-xl border border-border p-6">
          <DraftHeroHeadline
            activeProject={projects[2]}
            projects={projects}
            labels={HERO_LABELS}
            onSelectProject={(project) => setActiveId(project.id)}
            onAddProject={noop}
            onTogglePinProject={togglePin}
          />
        </div>

        <div className="rounded-xl border border-border p-8">
          <DraftHeroHeadline
            projects={projects}
            labels={HERO_LABELS}
            onSelectProject={(project) => setActiveId(project.id)}
            onAddProject={noop}
            onTogglePinProject={togglePin}
          />
        </div>

        <div className="rounded-xl border border-border p-8">
          <DraftHeroHeadline
            projects={[]}
            labels={HERO_LABELS}
            onSelectProject={noop}
            onAddProject={noop}
          />
        </div>

        <div className="relative flex h-72 flex-col overflow-hidden rounded-xl border border-border p-4">
          <div className="flex justify-end">
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                captureComposerRect();
                setIsDraft((value) => !value);
              }}
            >
              {isDraft ? 'Simulate submit (FLIP to bottom)' : 'Reset to draft center'}
            </Button>
          </div>
          {isDraft ? (
            <div className="min-h-0 flex-1" />
          ) : (
            <div className="min-h-0 flex-1 text-xs text-muted-foreground">
              Active conversation timeline…
            </div>
          )}
          <div ref={transitionGroupRef} className="relative shrink-0">
            {isDraft ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-full pb-4">
                <DraftHeroHeadline
                  activeProject={activeProject}
                  projects={projects}
                  labels={HERO_LABELS}
                  onSelectProject={(project) => setActiveId(project.id)}
                  onAddProject={noop}
                  onTogglePinProject={togglePin}
                />
              </div>
            ) : null}
            <div
              ref={composerAnchorRef}
              className="mx-auto max-w-xl rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground"
            >
              Unified composer mount surface
            </div>
          </div>
          {isDraft ? <div className="min-h-0 flex-1" /> : null}
        </div>
      </div>
    );
  },
};

export const DetailsPanelFloatingAndPopover: Story = {
  render: () => {
    const [visibleSections, setVisibleSections] = useState<
      Partial<Record<DetailsSectionId, boolean>>
    >({});
    const [popoverOpen, setPopoverOpen] = useState(false);
    const [popoverHandle] = useState(() => PopoverCreateHandle());
    const narrowContainerRef = useRef<HTMLDivElement | null>(null);
    const futureReset = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const handleToggleSection = (section: DetailsSectionId, visible: boolean) => {
      setVisibleSections((prev) => ({ ...prev, [section]: visible }));
    };

    return (
      <div className="flex flex-col gap-6 bg-background p-4">
        <div className="relative h-[580px] overflow-hidden rounded-xl border border-border bg-background p-6">
          <div className="max-w-lg space-y-2 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Inline Floating Glass Details Card</p>
            <p>
              Right-click the details card to customize visible sections. Hover Context and Usage
              Limits rows to inspect left-side detailed tooltips.
            </p>
          </div>
          <ConversationDetailsPanel
            mode="inline"
            open
            cwd="/Users/demo/baton-ai-workspace/batonai-t3-ui-port"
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
              },
              {
                taskId: 's3',
                targetId: 't-s3',
                title: 'Audit CSS tokens',
                status: 'completed',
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
              { content: 'Fix popover CSS width variable', status: 'completed' },
              {
                content: 'Implement floating glass details panel',
                status: 'in_progress',
                activeForm: 'Implementing floating glass details panel…',
              },
              { content: 'Verify Storybook coverage', status: 'pending' },
            ]}
            usage={{
              usedTokens: 168000,
              limitTokens: 200000,
              model: 'claude-sonnet-4-5',
              plan: 'Max Plan',
              windows: [
                { id: 'w5h', label: '5h window', usedPercent: 84, resetsAt: futureReset },
                { id: 'w7d', label: 'Weekly', usedPercent: 93, resetsAt: futureReset },
              ],
            }}
            resources={[
              {
                id: 'r1',
                kind: 'change',
                label: 'packages/ui/src/components/popover/popover-popup.tsx',
                path: 'packages/ui/src/components/popover/popover-popup.tsx',
                badge: 'update',
              },
              {
                id: 'r2',
                kind: 'change',
                label: 'packages/ui/src/components/conversation-details/thread-details-card.tsx',
                path: 'packages/ui/src/components/conversation-details/thread-details-card.tsx',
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
            labels={{ ...DETAILS_LABELS, title: 'Floating details' }}
            onOpenSubtasks={noop}
            onOpenSubtask={noop}
            onNavigateConversation={noop}
            onOpenSideChat={noop}
            onOpenInEditor={noop}
            onOpenResource={noop}
            onLoadMoreResources={noop}
            onRefreshUsage={noop}
            onToggleSection={handleToggleSection}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <ConversationDetailsPanel
            mode="embedded"
            cwd="/Users/demo/healthy"
            subtaskCount={0}
            waitingSubtaskCount={0}
            usage={{ usedTokens: 48000, limitTokens: 200000, windows: [] }}
            resources={[]}
            labels={{ ...DETAILS_LABELS, title: 'Healthy usage details' }}
            onOpenSubtasks={noop}
            onRefreshUsage={noop}
          />
          <ConversationDetailsPanel
            mode="embedded"
            cwd="/Users/demo/warning-82"
            subtaskCount={0}
            waitingSubtaskCount={0}
            usage={{
              usedTokens: 164000,
              limitTokens: 200000,
              stale: true,
              windows: [{ id: 'w1', label: '5h window', usedPercent: 82 }],
            }}
            resources={[]}
            labels={{ ...DETAILS_LABELS, title: 'Warning usage details' }}
            onOpenSubtasks={noop}
            onRefreshUsage={noop}
          />
          <ConversationDetailsPanel
            mode="embedded"
            cwd="/Users/demo/error-94"
            subtaskCount={0}
            waitingSubtaskCount={0}
            usage={{
              usedTokens: 188000,
              limitTokens: 200000,
              accountUnavailable: true,
              windows: [],
            }}
            resources={[]}
            labels={{ ...DETAILS_LABELS, title: 'Error usage details' }}
            onOpenSubtasks={noop}
            onRefreshUsage={noop}
          />
        </div>

        <div
          ref={narrowContainerRef}
          className="relative h-80 w-[520px] overflow-hidden rounded-xl border border-border bg-background"
        >
          <ConversationHeader
            projectTitle="batonai"
            title="Narrow viewport Popover downgrade"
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
          <ConversationDetailsPanel
            mode="popover"
            open={popoverOpen}
            popoverHandle={popoverHandle}
            popoverAnchor={narrowContainerRef}
            onOpenChange={setPopoverOpen}
            cwd="/Users/demo/batonai"
            subtaskCount={1}
            waitingSubtaskCount={0}
            usage={{ usedTokens: 42000, limitTokens: 200000, windows: [] }}
            resources={[
              { id: 'r1', kind: 'change', label: 'conversation-header.tsx', badge: 'update' },
            ]}
            labels={DETAILS_LABELS}
            onOpenSubtasks={noop}
            onOpenInEditor={noop}
            onOpenResource={noop}
            onRefreshUsage={noop}
          />
        </div>
      </div>
    );
  },
};
