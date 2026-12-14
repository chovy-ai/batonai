import { memo, type ReactNode, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Collapsible } from '../collapsible/collapsible';
import { CollapsiblePanel } from '../collapsible/collapsible-panel';
import { CollapsibleTrigger } from '../collapsible/collapsible-trigger';
import { BoundedStateCache, sectionCollapseAnchorScrollTop } from './pull-request-section-logic';

const openSectionsCache = new BoundedStateCache<boolean>(256);

export interface PullRequestSectionProps {
  readonly title: string;
  readonly name?: string;
  readonly openKey?: string;
  readonly defaultOpen?: boolean;
  readonly keepMounted?: boolean;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

export const PullRequestSection = memo(function PullRequestSection({
  title,
  name,
  openKey,
  defaultOpen = true,
  keepMounted = false,
  actions,
  children,
  className,
}: PullRequestSectionProps) {
  const [open, setOpen] = useState<boolean>(() =>
    openKey === undefined ? defaultOpen : (openSectionsCache.get(openKey) ?? defaultOpen),
  );
  const [scopedOpenKey, setScopedOpenKey] = useState(openKey);
  if (scopedOpenKey !== openKey) {
    setScopedOpenKey(openKey);
    setOpen(openKey === undefined ? defaultOpen : (openSectionsCache.get(openKey) ?? defaultOpen));
  }

  const headingRef = useRef<HTMLDivElement>(null);

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      const heading = headingRef.current;
      const section = heading?.closest<HTMLElement>('[data-pull-request-summary-section]');
      const scroller = heading?.closest<HTMLElement>('[data-pull-request-summary-scroll]');
      if (heading && section && scroller) {
        const target = sectionCollapseAnchorScrollTop({
          scrollTop: scroller.scrollTop,
          viewportTop: scroller.getBoundingClientRect().top,
          sectionTop: section.getBoundingClientRect().top,
          headingTop: heading.getBoundingClientRect().top,
        });
        if (target !== null) {
          scroller.scrollTop = target;
        }
      }
    }
    if (openKey !== undefined) {
      openSectionsCache.set(openKey, nextOpen);
    }
    setOpen(nextOpen);
  });

  return (
    <Collapsible
      open={open}
      onOpenChange={handleOpenChange}
      render={<section aria-label={title} className={className} />}
      data-pull-request-summary-section={name ?? ''}
    >
      <div
        ref={headingRef}
        className="sticky top-0 z-10 flex w-full items-center bg-background pr-4"
      >
        <CollapsibleTrigger className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-4 py-3 text-left text-xs font-medium text-muted-foreground hover:text-foreground">
          <span>{title}</span>
          <ChevronRight
            aria-hidden
            className={cn(
              'size-3.5 text-muted-foreground/60 transition-transform',
              open && 'rotate-90',
            )}
          />
        </CollapsibleTrigger>
        {actions}
      </div>
      <CollapsiblePanel keepMounted={keepMounted}>
        <div className="px-4 pb-4">{children}</div>
      </CollapsiblePanel>
    </Collapsible>
  );
});
