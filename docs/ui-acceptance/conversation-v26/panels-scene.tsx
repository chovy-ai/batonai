import {
  Button,
  ComposerBranchMenu,
  ComposerDirectoryMenu,
  type ComposerModelValue,
  Popover,
} from '@batonai/ui/components';
import { type ReactNode, useMemo, useState } from 'react';
import {
  contextWindows,
  noop,
  permission,
  projects,
  providers,
  tier,
} from '../../../packages/ui/browser/alignment/fixtures';
import { ComposerModelPanel } from '../../../packages/ui/src/components/conversation-composer/composer-model-panel';
import { ComposerPermissionPicker } from '../../../packages/ui/src/components/conversation-composer/composer-permission-picker';
import { ComposerUsage } from '../../../packages/ui/src/components/conversation-composer/composer-usage';

// Keep canonical-directory hues deterministic while matching the source board's example badges.
const directoryProjects = projects.map((project, index) => ({
  ...project,
  path: project.path.replace('/Users/chovy', index === 2 ? '/Users/design3' : '/Users/design7'),
}));
const branchOptions = [
  { name: 'codex/devin-ui-architecture', worktree: true },
  { name: 'main', updatedLabel: '2m' },
  { name: 'feat/composer-dock', updatedLabel: '1h' },
  { name: 'fix/project-icon-probe', updatedLabel: '1d' },
];
export function PanelsScene({ variant }: { variant: string }) {
  const [query, setQuery] = useState('');
  const [cwd, setCwd] = useState(directoryProjects[0]?.path);
  const [branch, setBranch] = useState(branchOptions[0]?.name);
  const [model, setModel] = useState<ComposerModelValue>({
    providerId: 'claude',
    modelId: '1',
    effort: 'high',
  });
  const [mode, setMode] = useState('default');
  const selection = useMemo(
    () => ({
      providers,
      value: model,
      onValueChange: setModel,
      permissionMode: { ...permission, value: mode, onValueChange: setMode },
      serviceTier: tier,
      contextWindows,
    }),
    [model, mode],
  );
  const usage = useMemo(
    () => ({
      context: { usedTokens: 76000, limitTokens: 200000 },
      windows: [
        {
          id: '5h',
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
  const visibleProjects = useMemo(
    () => directoryProjects.filter((p) => p.title.includes(query)),
    [query],
  );
  let content: ReactNode;
  if (variant === 'directory') {
    content = (
      <ComposerDirectoryMenu
        cwd={cwd}
        query={query}
        projects={visibleProjects}
        hasMore
        onQueryChange={setQuery}
        onSelectPath={setCwd}
        onShowMore={noop}
        onBrowse={noop}
      />
    );
  }
  if (variant === 'branch') {
    content = (
      <ComposerBranchMenu
        value={branch}
        query={query}
        branches={branchOptions.filter((b) => b.name.includes(query))}
        baseBranch="main"
        hasMore
        onQueryChange={setQuery}
        onSelect={setBranch}
        onLoadMore={noop}
        onCreateWorktree={noop}
      />
    );
  }
  if (variant === 'model' || variant === 'permission') {
    content = (
      <ComposerModelPanel
        selection={selection}
        model={providers[0]?.models[1]}
        effort={model.effort}
      />
    );
  }
  return (
    <main data-slot="panels-scene" style={{ paddingTop: 450, paddingLeft: 80 }}>
      {variant === 'usage' ? (
        <ComposerUsage {...usage} />
      ) : variant === 'permission-direct' ? (
        <ComposerPermissionPicker selection={selection.permissionMode} readOnly={false} />
      ) : (
        <Popover
          open
          label={variant}
          side="top"
          align="start"
          padding="none"
          trigger={<Button variant="subtle">{variant}</Button>}
        >
          {content}
        </Popover>
      )}
    </main>
  );
}
