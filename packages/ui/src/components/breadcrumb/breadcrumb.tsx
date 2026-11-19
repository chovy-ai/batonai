import { type MouseEventHandler, memo } from 'react';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';

export interface BreadcrumbItem {
  label: string;
  href: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

interface BreadcrumbProps {
  items: readonly BreadcrumbItem[];
  current: string;
  label?: string;
  /** Prevents wrapping so the breadcrumb stays on a single row (for example inside PageHeader). */
  singleLine?: boolean;
}

export const Breadcrumb = memo(function Breadcrumb({
  items,
  current,
  label = '页面路径',
  singleLine = false,
}: BreadcrumbProps) {
  return (
    <nav aria-label={label} data-slot="breadcrumb" className="min-w-0">
      <ol
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-label text-muted-foreground',
          singleLine ? '-m-1 flex-nowrap overflow-hidden p-1' : 'flex-wrap',
        )}
      >
        {items.map((item, index) => (
          <li
            key={`${item.href}-${index}`}
            className={cn('flex min-w-0 items-center gap-1.5', singleLine && 'max-w-40 shrink')}
          >
            <a
              href={item.href}
              title={item.label}
              onClick={item.onClick}
              className="min-w-0 truncate rounded-sm hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {item.label}
            </a>
            <ChevronRight size={13} aria-hidden="true" className="shrink-0" />
          </li>
        ))}
        <li
          aria-current="page"
          title={current}
          className={cn('min-w-0 truncate font-medium text-foreground', singleLine && 'flex-1')}
        >
          {current}
        </li>
      </ol>
    </nav>
  );
});
