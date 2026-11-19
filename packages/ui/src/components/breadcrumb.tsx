import { memo } from 'react';
import { ChevronRight } from '../icons';

interface BreadcrumbItem {
  label: string;
  href: string;
}

interface BreadcrumbProps {
  items: readonly BreadcrumbItem[];
  current: string;
  label?: string;
}

export const Breadcrumb = memo(function Breadcrumb({
  items,
  current,
  label = '页面路径',
}: BreadcrumbProps) {
  return (
    <nav aria-label={label} data-slot="breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden text-label text-muted-foreground">
        {items.map((item) => (
          <li key={item.href} className="flex min-w-0 shrink-1 items-center gap-1.5">
            <a
              href={item.href}
              title={item.label}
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
          className="min-w-0 flex-1 truncate font-medium text-foreground"
        >
          {current}
        </li>
      </ol>
    </nav>
  );
});
