import { type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileCode,
  Folder,
  FolderClosed,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { type DiffFileEntryView, resolveDiffKindBadge, splitDiffPath } from './parse-unified-diff';

export interface DiffFileTreePaneProps {
  readonly files: readonly DiffFileEntryView[];
  readonly selectedId: string | null;
  readonly headerLabel: string;
  readonly expandAllLabel: string;
  readonly collapseAllLabel: string;
  readonly onSelectFile: (id: string) => void;
}

interface TreeDirectoryGroup {
  readonly dir: string;
  readonly files: readonly DiffFileEntryView[];
}

export const DiffFileTreePane = memo(function DiffFileTreePane({
  files,
  selectedId,
  headerLabel,
  expandAllLabel,
  collapseAllLabel,
  onSelectFile,
}: DiffFileTreePaneProps) {
  const [collapsedDirs, setCollapsedDirs] = useState<Record<string, boolean>>({});

  const groups = useMemo<readonly TreeDirectoryGroup[]>(() => {
    const byDir = new Map<string, DiffFileEntryView[]>();
    for (const file of files) {
      const { dir } = splitDiffPath(file.path);
      const key = dir.replace(/\/$/, '');
      const list = byDir.get(key) ?? [];
      list.push(file);
      byDir.set(key, list);
    }
    return [...byDir.entries()].map(([dir, list]) => ({ dir, files: list }));
  }, [files]);

  const namedDirs = useMemo(() => groups.map((g) => g.dir).filter(Boolean), [groups]);
  const allExpanded = namedDirs.length > 0 && namedDirs.every((dir) => !collapsedDirs[dir]);

  const handleToggleAllDirs = usePersistCallback(() => {
    const collapse = allExpanded;
    const next: Record<string, boolean> = {};
    for (const dir of namedDirs) {
      next[dir] = collapse;
    }
    setCollapsedDirs(next);
  });

  const handleToggleDir = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const dir = event.currentTarget.dataset.dirPath;
    if (dir !== undefined) {
      setCollapsedDirs((prev) => ({ ...prev, [dir]: !prev[dir] }));
    }
  });

  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.fileId;
    if (id) {
      onSelectFile(id);
    }
  });

  const folderToggleLabel = allExpanded ? collapseAllLabel : expandAllLabel;

  return (
    <aside
      aria-label={headerLabel}
      data-slot="diff-file-tree-pane"
      className="flex min-h-0 w-56 shrink-0 flex-col border-l border-border/60 bg-background"
    >
      <div className="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2 text-xs text-muted-foreground">
        <span className="px-1 font-medium text-foreground">{headerLabel}</span>
        <span className="ml-auto tabular-nums">{files.length}</span>
        {namedDirs.length > 0 ? (
          <SharedTooltipTrigger label={folderToggleLabel} side="bottom">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={folderToggleLabel}
              onClick={handleToggleAllDirs}
            >
              {allExpanded ? (
                <ChevronsDownUp className="size-3.5" aria-hidden />
              ) : (
                <ChevronsUpDown className="size-3.5" aria-hidden />
              )}
            </Button>
          </SharedTooltipTrigger>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        <ul aria-label={headerLabel} className="flex flex-col gap-0.5">
          {groups.map((group) => {
            const isDirCollapsed = Boolean(group.dir && collapsedDirs[group.dir]);
            return (
              <li key={group.dir || '__root__'} className="flex flex-col gap-0.5">
                {group.dir ? (
                  <button
                    type="button"
                    aria-expanded={!isDirCollapsed}
                    data-dir-path={group.dir}
                    onClick={handleToggleDir}
                    className="flex h-6 w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-left text-2xs text-muted-foreground transition-colors hover:bg-tree-hover hover:text-foreground"
                  >
                    {isDirCollapsed ? (
                      <ChevronRight className="size-3 shrink-0" aria-hidden />
                    ) : (
                      <ChevronDown className="size-3 shrink-0" aria-hidden />
                    )}
                    {isDirCollapsed ? (
                      <FolderClosed className="size-3.5 shrink-0" aria-hidden />
                    ) : (
                      <Folder className="size-3.5 shrink-0" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1 truncate">{group.dir}</span>
                  </button>
                ) : null}
                {!isDirCollapsed ? (
                  <ul className="flex flex-col gap-0.5">
                    {group.files.map((file) => {
                      const badge = resolveDiffKindBadge(file.kind);
                      const { name } = splitDiffPath(file.path);
                      const active = selectedId === file.id;
                      return (
                        <li key={file.id}>
                          <button
                            type="button"
                            aria-current={active ? 'true' : undefined}
                            data-file-id={file.id}
                            onClick={handleSelectClick}
                            className={cn(
                              'flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md pr-2 text-left text-xs transition-colors',
                              group.dir ? 'pl-5' : 'pl-2',
                              active
                                ? 'bg-tree-selected font-medium text-foreground'
                                : 'text-foreground/85 hover:bg-tree-hover hover:text-foreground',
                            )}
                          >
                            <FileCode
                              className="size-3.5 shrink-0 text-muted-foreground"
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1 truncate">{name}</span>
                            <span
                              className={cn(
                                'shrink-0 font-mono text-2xs font-semibold tabular-nums',
                                badge.textClass,
                              )}
                            >
                              {badge.letter}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
});
