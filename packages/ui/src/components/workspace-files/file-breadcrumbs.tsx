import { type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, Folder } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface FileBreadcrumbsProps {
  readonly currentPath: string;
  readonly folderTrail?: string;
  readonly rootLabel: string;
  readonly ariaLabel?: string;
  readonly onNavigate: (path: string) => void;
  readonly className?: string;
}

interface BreadcrumbSegment {
  readonly label: string;
  readonly path: string;
  readonly isTrail: boolean;
}

export const FileBreadcrumbs = memo(function FileBreadcrumbs({
  currentPath,
  folderTrail,
  rootLabel,
  ariaLabel,
  onNavigate,
  className,
}: FileBreadcrumbsProps) {
  const segments = useMemo<BreadcrumbSegment[]>(() => {
    const normalizedCurrent = currentPath.replace(/^\/+|\/+$/g, '');
    const normalizedTrail = (folderTrail ?? '').replace(/^\/+|\/+$/g, '');
    const full =
      normalizedTrail &&
      (normalizedCurrent === '' || normalizedTrail.startsWith(`${normalizedCurrent}/`))
        ? normalizedTrail
        : normalizedCurrent;

    const parts = full ? full.split('/').filter(Boolean) : [];
    const currentDepth = normalizedCurrent
      ? normalizedCurrent.split('/').filter(Boolean).length
      : 0;
    const result: BreadcrumbSegment[] = [{ label: rootLabel, path: '', isTrail: false }];
    let acc = '';
    for (let i = 0; i < parts.length; i += 1) {
      const segment = parts[i] ?? '';
      acc = acc ? `${acc}/${segment}` : segment;
      result.push({ label: segment, path: acc, isTrail: i >= currentDepth });
    }
    return result;
  }, [currentPath, folderTrail, rootLabel]);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.breadcrumbPath;
    if (path !== undefined) {
      onNavigate(path);
    }
  });

  return (
    <nav
      aria-label={ariaLabel ?? rootLabel}
      data-slot="file-breadcrumbs"
      className={cn('flex min-w-0 items-center overflow-x-auto text-xs', className)}
    >
      <ol className="flex items-center">
        {segments.map((segment, index) => {
          const isCurrent =
            !segment.isTrail && (index === segments.length - 1 || segments[index + 1]?.isTrail);
          const tooltipPath = segment.path || rootLabel;
          return (
            <li
              key={segment.path || 'root'}
              data-file-crumb
              data-current-file-crumb={isCurrent}
              className="flex min-w-0 shrink-0 items-center"
            >
              {index > 0 ? (
                <ChevronRight
                  className="mx-0.5 size-3.5 shrink-0 text-muted-foreground/60"
                  aria-hidden
                />
              ) : null}
              <SharedTooltipTrigger label={tooltipPath} side="bottom">
                {isCurrent ? (
                  <span
                    aria-current="page"
                    className="inline-flex h-6 max-w-40 items-center gap-1 rounded-sm px-1 font-medium text-foreground"
                  >
                    {index === 0 ? (
                      <Folder className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                    ) : null}
                    <span className="truncate">{segment.label}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    data-breadcrumb-path={segment.path}
                    onClick={handleClick}
                    className={cn(
                      'inline-flex h-6 max-w-36 cursor-pointer items-center gap-1 rounded-sm px-1 text-left outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      segment.isTrail ? 'text-muted-foreground italic' : 'text-muted-foreground',
                    )}
                  >
                    {index === 0 ? <Folder className="size-3 shrink-0" aria-hidden /> : null}
                    <span className="truncate">{segment.label}</span>
                  </button>
                )}
              </SharedTooltipTrigger>
            </li>
          );
        })}
      </ol>
    </nav>
  );
});
