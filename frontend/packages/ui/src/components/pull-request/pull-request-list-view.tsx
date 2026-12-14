import { memo, useDeferredValue, useMemo } from 'react';
import { Eye, Layers, type LucideIcon, PenLine, Users } from '../../icons';
import { cn } from '../../lib/cn';
import { Separator } from '../separator/separator';
import type { PullRequestCheckRunView } from './pull-request-check-run-row';
import {
  PullRequestListRow,
  type PullRequestListRowItem,
  type PullRequestListRowLabels,
} from './pull-request-list-row';
import { PullRequestSpeedModeProvider } from './pull-request-list-speed-context';
import type { PullRequestSpeedActionKind } from './pull-request-speed-actions';

export interface PullRequestListGroupView {
  readonly id: string;
  readonly label: string;
  readonly items: readonly PullRequestListRowItem[];
}

export interface PullRequestListViewProps {
  readonly groups: readonly PullRequestListGroupView[];
  readonly showGroupHeaders?: boolean;
  readonly showRepoInRow?: boolean;
  readonly selectedKey?: string;
  readonly locale?: string;
  readonly checksByRow?: Readonly<Record<string, readonly PullRequestCheckRunView[]>>;
  readonly loadingChecksByRow?: Readonly<Record<string, boolean>>;
  readonly closingKeys?: ReadonlySet<string>;
  readonly sweepingKeys?: ReadonlySet<string>;
  readonly forceSpeedActions?: boolean;
  readonly getRowLabels: (item: PullRequestListRowItem) => PullRequestListRowLabels;
  readonly onSelect: (item: PullRequestListRowItem) => void;
  readonly onIntent?: (item: PullRequestListRowItem | null) => void;
  readonly onLoadChecks?: (item: PullRequestListRowItem) => void;
  readonly onCopyLink?: (url: string) => void;
  readonly onOpenExternal?: (url: string) => void;
  readonly onSpeedAction?: (
    item: PullRequestListRowItem,
    action: PullRequestSpeedActionKind,
  ) => void;
  readonly onCloseSweepStart?: (item: PullRequestListRowItem, event: PointerEvent) => void;
}

const FIRST_PAINT_ROWS = 24;

const GROUP_ICONS: Readonly<Record<string, LucideIcon>> = {
  authored: PenLine,
  reviewRequested: Eye,
  others: Users,
};

function firstPaintGroups(
  groups: readonly PullRequestListGroupView[],
): readonly PullRequestListGroupView[] {
  let left = FIRST_PAINT_ROWS;
  return groups.flatMap((group) => {
    const items = group.items.slice(0, left);
    left -= items.length;
    return items.length === 0 ? [] : [{ ...group, items }];
  });
}

export const PullRequestListView = memo(function PullRequestListView({
  groups,
  showGroupHeaders = true,
  showRepoInRow = true,
  selectedKey,
  locale = 'en-US',
  checksByRow,
  loadingChecksByRow,
  closingKeys,
  sweepingKeys,
  forceSpeedActions = false,
  getRowLabels,
  onSelect,
  onIntent,
  onLoadChecks,
  onCopyLink,
  onOpenExternal,
  onSpeedAction,
  onCloseSweepStart,
}: PullRequestListViewProps) {
  const initialGroups = useMemo(() => firstPaintGroups(groups), [groups]);
  const shownGroups = useDeferredValue(groups, initialGroups);
  const fullCounts = useMemo(
    () => new Map(groups.map((group) => [group.id, group.items.length])),
    [groups],
  );

  return (
    <PullRequestSpeedModeProvider forceVisible={forceSpeedActions}>
      <div
        className={cn(
          'space-y-3',
          sweepingKeys && sweepingKeys.size > 0 && '**:pointer-events-none',
        )}
      >
        {shownGroups.map((group) => {
          const Icon = GROUP_ICONS[group.id] ?? Layers;
          const totalCount = fullCounts.get(group.id) ?? group.items.length;
          return (
            <div key={group.id} className="space-y-0.5">
              {showGroupHeaders && group.label ? (
                <div className="flex items-center gap-2 px-3 pb-1 text-xs font-medium text-muted-foreground">
                  <Icon aria-hidden className="size-3.5 shrink-0" />
                  <h2 className="shrink-0">{group.label}</h2>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{totalCount}</span>
                  <Separator className="min-w-2 flex-1" />
                </div>
              ) : null}
              {group.items.map((item) => (
                <PullRequestListRow
                  key={item.id}
                  item={item}
                  labels={getRowLabels(item)}
                  selected={selectedKey === item.id}
                  showRepo={showRepoInRow}
                  locale={locale}
                  checks={checksByRow?.[item.id]}
                  loadingChecks={Boolean(loadingChecksByRow?.[item.id])}
                  closing={Boolean(closingKeys?.has(item.id))}
                  sweeping={Boolean(sweepingKeys?.has(item.id))}
                  onSelect={onSelect}
                  onIntent={onIntent}
                  onLoadChecks={onLoadChecks}
                  onCopyLink={onCopyLink}
                  onOpenExternal={onOpenExternal}
                  onSpeedAction={onSpeedAction}
                  onCloseSweepStart={onCloseSweepStart}
                />
              ))}
            </div>
          );
        })}
      </div>
    </PullRequestSpeedModeProvider>
  );
});
