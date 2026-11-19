import { memo, type ReactNode, useId, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';

export interface SidebarGroupProps {
  label?: string;
  action?: ReactNode;
  collapsible?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export const SidebarGroup = memo(function SidebarGroup({
  label,
  action,
  collapsible = false,
  open: controlledOpen,
  defaultOpen = true,
  onOpenChange,
  children,
}: SidebarGroupProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const contentId = useId();
  const toggle = usePersistCallback(() => {
    const next = !open;
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  });

  return (
    <section data-slot="sidebar-group" className="grid gap-1">
      {label && (
        <div className="flex items-center justify-between gap-1 px-2 py-0.5">
          {collapsible ? (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={contentId}
              onClick={toggle}
              className="flex min-w-0 flex-1 items-center gap-1 rounded-sm py-0.5 text-left text-caption font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ChevronDown
                size={12}
                aria-hidden="true"
                className={cn('shrink-0 motion-safe:transition-transform', !open && '-rotate-90')}
              />
              <span className="truncate">{label}</span>
            </button>
          ) : (
            <h2 className="truncate text-caption font-medium text-muted-foreground">{label}</h2>
          )}
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {(!collapsible || open) && (
        <ul id={contentId} className="grid gap-0.5">
          {children}
        </ul>
      )}
    </section>
  );
});
