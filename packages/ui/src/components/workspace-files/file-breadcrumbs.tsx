import { type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, Folder } from '../../icons';
import { cn } from '../../lib/cn';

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
      className={cn('flex min-w-0 items-center gap-0.5 overflow-x-auto text-xs', className)}
    >
      {segments.map((segment, index) => {
        const isLastActive =
          !segment.isTrail && (index === segments.length - 1 || segments[index + 1]?.isTrail);
        return (
          <div key={segment.path || 'root'} className="flex shrink-0 items-center gap-0.5">
            {index > 0 ? (
              <ChevronRight className="size-3 shrink-0 text-muted-foreground/60" aria-hidden />
            ) : null}
            <button
              type="button"
              data-breadcrumb-path={segment.path}
              onClick={handleClick}
              className={cn(
                'inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-accent hover:text-foreground',
                isLastActive && 'font-medium text-foreground',
                !isLastActive && !segment.isTrail && 'text-muted-foreground',
                segment.isTrail && 'text-muted-foreground italic',
              )}
            >
              {index === 0 ? <Folder className="size-3 shrink-0" aria-hidden /> : null}
              <span className="max-w-32 truncate">{segment.label}</span>
            </button>
          </div>
        );
      })}
    </nav>
  );
});
