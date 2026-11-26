import { memo, type ReactNode, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronDown, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';

export interface SidebarTreeSectionProps {
  readonly title: string;
  readonly titleIcon?: ReactNode;
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly collapsible?: boolean;
  readonly action?: ReactNode;
  readonly empty?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string;
}

export const SidebarTreeSection = memo(function SidebarTreeSection({
  title,
  titleIcon,
  open,
  defaultOpen = true,
  onOpenChange,
  collapsible = true,
  action,
  empty,
  children,
  className,
}: SidebarTreeSectionProps) {
  const t = useTranslator(uiMessages);
  const contentId = useId();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = collapsible ? (open ?? uncontrolledOpen) : true;
  const toggle = usePersistCallback(() => {
    const next = !isOpen;
    if (open === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  });

  const hasChildren = children !== null && children !== undefined && children !== false;

  return (
    <section data-slot="sidebar-tree-section" className={cn('flex flex-col gap-0.5', className)}>
      <div className="flex h-6 items-center justify-between gap-1 px-2">
        {collapsible ? (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={contentId}
            aria-label={
              isOpen
                ? t('sidebarTreeCollapseSection', { title })
                : t('sidebarTreeExpandSection', { title })
            }
            onClick={toggle}
            className="flex min-w-0 items-center gap-1 rounded-sm py-0.5 text-micro font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {isOpen ? (
              <ChevronDown size={12} aria-hidden="true" className="shrink-0" />
            ) : (
              <ChevronRight size={12} aria-hidden="true" className="shrink-0" />
            )}
            <span className="truncate">{title}</span>
            {titleIcon && (
              <span aria-hidden="true" className="flex shrink-0 items-center text-muted-foreground">
                {titleIcon}
              </span>
            )}
          </button>
        ) : (
          <span className="flex min-w-0 items-center gap-1 text-micro font-medium text-muted-foreground">
            <span className="truncate">{title}</span>
            {titleIcon && (
              <span aria-hidden="true" className="flex shrink-0 items-center">
                {titleIcon}
              </span>
            )}
          </span>
        )}
        {action && <div className="flex shrink-0 items-center">{action}</div>}
      </div>
      {isOpen && (
        <div id={contentId} className="flex flex-col gap-0.5">
          {hasChildren ? children : empty}
        </div>
      )}
    </section>
  );
});
