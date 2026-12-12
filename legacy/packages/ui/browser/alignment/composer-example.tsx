import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  ComposerBranchMenu,
  type ComposerModelValue,
  ConversationComposer,
  Popover,
} from '@batonai/ui/components';
import { Folder, GitBranch } from '@batonai/ui/icons';
import { useMemo, useState } from 'react';
import { ComposerDirectoryMenu } from '../../src/components/conversation-composer/composer-directory-menu';
import {
  attachmentDraft,
  attachments,
  commands,
  contextWindows,
  longDraft,
  maxDraft,
  mediumDraft,
  noop,
  permission,
  projects,
  providers,
  quotes,
  references,
  shortDraft,
  tier,
} from './fixtures';

export function AlignmentComposer({ variant = 'short' }: { variant?: string }) {
  const initial =
    (
      {
        running:
          'Once this pass finishes, run `pnpm typecheck` and the UI\narchitecture checks; fix any violations without pausing to ask.',
        attachments: attachmentDraft,
        medium: mediumDraft,
        long: longDraft,
        max: maxDraft,
        empty: '',
      } as Record<string, string>
    )[variant] ?? shortDraft;
  const [value, setValue] = useState(initial);
  const [model, setModel] = useState<ComposerModelValue>({
    providerId: 'claude',
    modelId: '1',
    effort: 'high',
  });
  const [query, setQuery] = useState('');
  const [branchQuery, setBranchQuery] = useState('');
  const [branch, setBranch] = useState('codex/devin-ui-architecture');
  const [moreBranches, setMoreBranches] = useState(false);
  const branchOptions = useMemo(
    () =>
      [
        { name: 'codex/devin-ui-architecture', worktree: true },
        { name: 'main', updatedLabel: '2m' },
        { name: 'feat/composer-dock', updatedLabel: '1h' },
        { name: 'fix/project-icon-probe', updatedLabel: '1d' },
        ...(moreBranches ? [{ name: 'release', updatedLabel: '2d' }] : []),
      ].filter((item) => item.name.includes(branchQuery)),
    [branchQuery, moreBranches],
  );
  const loadBranches = usePersistCallback(() => setMoreBranches(true));
  const [cwd, setCwd] = useState(projects[0]?.path ?? '');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const selectPath = usePersistCallback((path: string) => {
    setCwd(path);
    setDirectoryOpen(false);
  });
  const modelSelection = useMemo(
    () => ({
      providers,
      value: model,
      onValueChange: setModel,
      permissionMode: permission,
      serviceTier: tier,
      contextWindows,
    }),
    [model],
  );
  const submit = useMemo(
    () => ({
      label: variant === 'running' ? 'Stop' : 'Send',
      status: 'ready' as const,
      intent: variant === 'running' ? ('stop' as const) : ('send' as const),
      onActivate: noop,
    }),
    [variant],
  );
  const queue = useMemo(
    () =>
      variant === 'running'
        ? { label: 'Queue', status: 'ready' as const, onActivate: noop }
        : undefined,
    [variant],
  );
  const usage = useMemo(
    () => ({
      context: { usedTokens: 76000, limitTokens: 200000 },
      windows: [
        {
          id: 'five-hour',
          label: '5-hour window',
          usedPercent: 38,
          resetsAt: new Date(Date.now() + 134 * 60_000),
        },
      ],
      weeklyQuota: { remainingPercent: 84, resetAt: '2026-12-03T18:00:00+08:00' },
      onRefresh: noop,
      compact: { disabled: false, onActivate: noop },
    }),
    [],
  );
  return (
    <>
      <output aria-label="Draft value" className="sr-only">
        {value}
      </output>
      <ConversationComposer
        label="Compose"
        value={value}
        onValueChange={setValue}
        placeholder="Describe what you want to build, @ to reference files or skills, / for commands"
        attachments={variant === 'attachments' ? attachments : undefined}
        onRemoveAttachment={noop}
        onRestorePaste={noop}
        commands={variant === 'slash' ? commands : undefined}
        onCommandSelect={variant === 'slash' ? noop : undefined}
        references={variant === 'mentions' ? references : undefined}
        quotes={variant === 'quotes' ? quotes : undefined}
        onRemoveQuoteItem={noop}
        onClearQuotes={noop}
        onJumpToQuote={noop}
        model={modelSelection}
        usage={usage}
        onFilesAdded={noop}
        submitAction={submit}
        secondaryAction={queue}
        header={
          <>
            <Popover
              label="Working directory"
              open={directoryOpen}
              onOpenChange={setDirectoryOpen}
              side="top"
              padding="none"
              trigger={
                <Button variant="tray" size="xs">
                  <Folder size={13} className="size-3.25" />
                  new-multica
                </Button>
              }
            >
              <ComposerDirectoryMenu
                cwd={cwd}
                query={query}
                projects={projects}
                hasMore
                onQueryChange={setQuery}
                onSelectPath={selectPath}
                onShowMore={noop}
                onBrowse={noop}
              />
            </Popover>
            <Popover
              label="Git branch"
              side="top"
              padding="none"
              trigger={
                <Button variant="tray" size="xs">
                  <GitBranch size={13} className="size-3.25" />
                  <span className="font-mono">codex/devin-ui-architec…</span>
                </Button>
              }
            >
              <ComposerBranchMenu
                value={branch}
                query={branchQuery}
                branches={branchOptions}
                baseBranch="main"
                hasMore={!moreBranches}
                onQueryChange={setBranchQuery}
                onSelect={setBranch}
                onLoadMore={loadBranches}
                onCreateWorktree={noop}
              />
            </Popover>
          </>
        }
      />
    </>
  );
}
