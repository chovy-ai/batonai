import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useMemo,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FolderClosed } from '../../icons';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyMedia } from '../empty/empty-media';
import { EmptyTitle } from '../empty/empty-title';
import { Spinner } from '../spinner/spinner';
import { FileBreadcrumbs } from './file-breadcrumbs';
import { FileTreeHeader } from './file-tree-header';
import { FileTreeRow } from './file-tree-row';
import {
  flattenWorkspaceTree,
  type WorkspaceFileEntry,
  type WorkspaceFileTreeLabels,
} from './workspace-files-types';

export interface WorkspaceFileTreeProps {
  readonly currentPath: string;
  readonly folderTrail?: string;
  readonly entries: readonly WorkspaceFileEntry[];
  readonly childrenByPath?: Readonly<Record<string, readonly WorkspaceFileEntry[]>>;
  readonly expandedPaths?: readonly string[];
  readonly activeFilePath?: string;
  readonly truncated?: boolean;
  readonly loading?: boolean;
  readonly error?: string;
  readonly allExpanded?: boolean;
  readonly labels: WorkspaceFileTreeLabels;
  readonly onNavigateDirectory: (path: string) => void;
  readonly onToggleDirectory?: (path: string) => void;
  readonly onToggleAllDirectories?: () => void;
  readonly onRefresh?: () => void;
  readonly onOpenFile: (path: string) => void;
  readonly onOpenInEditor?: () => void;
}

const EMPTY_EXPANDED: readonly string[] = [];
const EMPTY_CHILDREN: Readonly<Record<string, readonly WorkspaceFileEntry[]>> = {};

export const WorkspaceFileTree = memo(function WorkspaceFileTree({
  currentPath,
  folderTrail,
  entries,
  childrenByPath = EMPTY_CHILDREN,
  expandedPaths = EMPTY_EXPANDED,
  activeFilePath,
  truncated = false,
  loading = false,
  error,
  allExpanded = false,
  labels,
  onNavigateDirectory,
  onToggleDirectory,
  onToggleAllDirectories,
  onRefresh,
  onOpenFile,
  onOpenInEditor,
}: WorkspaceFileTreeProps) {
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();
  const rows = useMemo(
    () => flattenWorkspaceTree(entries, childrenByPath, new Set(expandedPaths), query),
    [childrenByPath, entries, expandedPaths, query],
  );
  const hasDirectories = useMemo(
    () => entries.some((entry) => entry.kind === 'directory'),
    [entries],
  );

  const handleFilterChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) =>
    setFilter(e.target.value),
  );
  const handleClearFilter = usePersistCallback(() => setFilter(''));
  const handleFilterKeyDown = usePersistCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) {
      return;
    }
    if (filter) {
      e.preventDefault();
      setFilter('');
    } else {
      e.currentTarget.blur();
    }
  });
  const handleRowClick = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const path = e.currentTarget.dataset.entryPath;
    if (!path) {
      return;
    }
    if (e.currentTarget.dataset.entryKind === 'directory') {
      (onToggleDirectory ?? onNavigateDirectory)(path);
    } else {
      onOpenFile(path);
    }
  });
  const handleRowDoubleClick = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const path = e.currentTarget.dataset.entryPath;
    if (path && e.currentTarget.dataset.entryKind === 'directory') {
      onNavigateDirectory(path);
    }
  });

  return (
    <div data-slot="workspace-file-tree" className="flex h-full min-h-0 flex-col bg-background">
      <FileTreeHeader
        filter={filter}
        loading={loading}
        hasDirectories={hasDirectories}
        allExpanded={allExpanded}
        labels={labels}
        onFilterChange={handleFilterChange}
        onFilterKeyDown={handleFilterKeyDown}
        onClearFilter={handleClearFilter}
        onRefresh={onRefresh}
        onToggleAllDirectories={onToggleAllDirectories}
        onOpenInEditor={onOpenInEditor}
      />
      {currentPath || folderTrail ? (
        <div className="flex h-8 shrink-0 items-center border-b border-border/60 bg-background px-2">
          <FileBreadcrumbs
            currentPath={currentPath}
            folderTrail={folderTrail}
            rootLabel={labels.rootLabel}
            ariaLabel={`${labels.rootLabel} directory breadcrumb`}
            onNavigate={onNavigateDirectory}
            className="min-w-0 flex-1"
          />
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-error-surface px-3 py-2 text-xs text-destructive-foreground"
        >
          <span className="min-w-0 truncate">{error}</span>
          {onRefresh ? (
            <Button variant="outline" size="xs" onClick={onRefresh}>
              {labels.retry ?? 'Retry'}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {loading && entries.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            <span>{labels.loading}</span>
          </div>
        ) : rows.length === 0 ? (
          query ? (
            <div role="status" className="px-3 py-4 text-xs text-muted-foreground">
              {labels.noMatches ?? 'No matching files.'}
            </div>
          ) : (
            <Empty className="h-full">
              <EmptyMedia variant="icon">
                <FolderClosed className="size-4.5 text-muted-foreground" aria-hidden />
              </EmptyMedia>
              <EmptyTitle>{labels.emptyTitle}</EmptyTitle>
              <EmptyDescription>{labels.emptyDescription}</EmptyDescription>
            </Empty>
          )
        ) : (
          <div className="flex flex-col gap-0.5">
            <ul aria-label={labels.rootLabel} className="flex flex-col gap-0.5">
              {rows.map(({ entry, depth, expanded }) => (
                <li key={entry.path}>
                  <FileTreeRow
                    entry={entry}
                    depth={depth}
                    expanded={expanded}
                    active={activeFilePath === entry.path}
                    onClick={handleRowClick}
                    onDoubleClick={handleRowDoubleClick}
                  />
                </li>
              ))}
            </ul>
            {truncated ? (
              <p className="px-2 py-1.5 text-2xs text-muted-foreground">{labels.truncatedNotice}</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
});
