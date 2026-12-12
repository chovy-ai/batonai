import { type MouseEventHandler, memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Link } from '../link/link';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { TruncatedText } from '../truncated-text/truncated-text';

export interface BreadcrumbItem {
  label: string;
  href: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

interface BreadcrumbProps {
  items: readonly BreadcrumbItem[];
  current: string;
  currentIcon?: ReactNode;
  label?: string;
  /** Prevents wrapping so the breadcrumb stays on a single row (for example inside PageHeader). */
  singleLine?: boolean;
  separator?: 'chevron' | 'slash';
  currentMono?: boolean;
  size?: 'default' | 'compact' | 'identity';
}

export const Breadcrumb = memo(function Breadcrumb({
  items,
  current,
  currentIcon,
  label,
  singleLine = false,
  separator = 'chevron',
  currentMono = false,
  size = 'default',
}: BreadcrumbProps) {
  const t = useTranslator(uiMessages);
  const resolvedLabel = label ?? t('breadcrumbLabel');
  return (
    <TooltipProvider>
      <nav aria-label={resolvedLabel} data-slot="breadcrumb" className="min-w-0">
        <ol
          className={cn(
            'flex min-w-0 items-center gap-1.5 font-medium text-muted-foreground',
            size === 'compact'
              ? 'gap-1 text-[13px] font-normal'
              : size === 'identity'
                ? 'gap-[7px] text-label font-normal'
                : 'text-body',
            singleLine ? '-m-1 flex-nowrap overflow-hidden p-1' : 'flex-wrap',
          )}
        >
          {items.map((item, index) => (
            <li
              key={`${item.href}-${index}`}
              className={cn(
                'flex min-w-0 items-center gap-1.5',
                size === 'compact' && 'gap-[2.5px]',
                singleLine && 'max-w-40 shrink',
              )}
            >
              <Tooltip content={item.label}>
                <Link
                  variant="unstyled"
                  href={item.href}
                  onClick={item.onClick}
                  className="min-w-0 truncate rounded-sm hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-shadow-task-selection"
                >
                  {item.label}
                </Link>
              </Tooltip>
              {separator === 'slash' ? (
                <span aria-hidden="true" className="shrink-0 text-muted-foreground/60">
                  /
                </span>
              ) : (
                <ChevronRight
                  size={size === 'default' ? 13 : 12}
                  aria-hidden="true"
                  className="shrink-0"
                />
              )}
            </li>
          ))}
          <li
            aria-current="page"
            className={cn(
              'min-w-0 truncate text-foreground',
              currentMono && 'font-mono font-medium',
              currentMono && size === 'compact' && 'translate-y-px',
              singleLine && 'flex-1',
              currentIcon && 'flex items-center gap-1.5',
              size === 'identity' && 'gap-2 text-task-body font-medium',
            )}
          >
            {currentIcon && (
              <span className="flex shrink-0 items-center" aria-hidden="true">
                {currentIcon}
              </span>
            )}
            <TruncatedText text={current} />
          </li>
        </ol>
      </nav>
    </TooltipProvider>
  );
});
