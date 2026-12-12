import { type ChangeEvent, type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Search } from '../../icons';
import { Button } from '../button/button';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import { InputGroup } from '../input-group/input-group';
import { InputGroupAddon } from '../input-group/input-group-addon';
import { InputGroupInput } from '../input-group/input-group-input';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import { FileBreadcrumbs } from './file-breadcrumbs';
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
  readonly labels: WorkspaceFileTreeLabels;
  readonly onNavigateDirectory: (path: string) => void;
  readonly onToggleDirectory?: (path: string) => void;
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
  labels,
  onNavigateDirectory,
  onToggleDirectory,
  onOpenFile,
  onOpenInEditor,
}: WorkspaceFileTreeProps) {
  const [filter, setFilter] = useState('');

  const rows = useMemo(
    () =>
      flattenWorkspaceTree(
        entries,
        childrenByPath,
        new Set(expandedPaths),
        filter.trim().toLowerCase(),
      ),
    [childrenByPath, entries, expandedPaths, filter],
  );

  const handleFilterChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setFilter(event.target.value);
  });
  const handleRowClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.entryPath;
    if (!path) {
      return;
    }
    if (event.currentTarget.dataset.entryKind === 'directory') {
      if (onToggleDirectory) {
        onToggleDirectory(path);
      } else {
        onNavigateDirectory(path);
      }
    } else {
      onOpenFile(path);
    }
  });
  const handleRowDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.entryPath;
    if (path && event.currentTarget.dataset.entryKind === 'directory') {
      onNavigateDirectory(path);
    }
  });

  return (
    <div data-slot="workspace-file-tree" className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center justify-between gap-1.5 border-b border-border/60 px-2">
        <FileBreadcrumbs
          currentPath={currentPath}
          folderTrail={folderTrail}
          rootLabel={labels.rootLabel}
          ariaLabel={`${labels.rootLabel} directory breadcrumb`}
          onNavigate={onNavigateDirectory}
          className="min-w-0 flex-1"
        />
        {onOpenInEditor ? (
          <SharedTooltipTrigger label={labels.openInEditor} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={labels.openInEditor}
              onClick={onOpenInEditor}
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        ) : null}
      </div>
      <div className="shrink-0 border-b border-border/60 px-2 py-1.5">
        <InputGroup variant="ghost">
          <InputGroupAddon align="inline-start">
            <Search className="size-3.5 text-muted-foreground" aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            size="sm"
            value={filter}
            onChange={handleFilterChange}
            placeholder={labels.filterPlaceholder}
            aria-label={labels.filterPlaceholder}
          />
        </InputGroup>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            <span>{labels.loading}</span>
          </div>
        ) : rows.length === 0 ? (
          <Empty className="h-full">
            <EmptyTitle>{labels.emptyTitle}</EmptyTitle>
            <EmptyDescription>{labels.emptyDescription}</EmptyDescription>
          </Empty>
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
