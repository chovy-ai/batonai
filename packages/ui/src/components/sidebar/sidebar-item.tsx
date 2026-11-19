import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { AttentionDot } from '../attention-dot/attention-dot';

export interface SidebarItemProps {
  label: string;
  icon?: ReactNode;
  active?: boolean;
  badge?: ReactNode;
  attention?: boolean;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
}

export const SidebarItem = memo(function SidebarItem({
  label,
  icon,
  active = false,
  badge,
  attention = false,
  disabled = false,
  href,
  onClick,
}: SidebarItemProps) {
  const shell = useAppShellContext();
  const handleClick = usePersistCallback(() => {
    if (disabled) {
      return;
    }
    onClick?.();
    if (shell?.isCompact) {
      shell.closeSidebar();
    }
  });

  const itemClass = cn(
    'flex min-h-8 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-label motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    active
      ? 'bg-selection font-medium text-foreground hover:bg-selection-hover'
      : 'text-foreground hover:bg-muted',
    disabled && 'pointer-events-none opacity-50',
  );

  const content = (
    <>
      {icon && (
        <span aria-hidden="true" className="shrink-0 text-muted-foreground [&>svg]:size-4">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {attention && <AttentionDot />}
      {badge !== undefined && badge !== null && (
        <span className="shrink-0 text-micro text-muted-foreground tabular-nums">{badge}</span>
      )}
    </>
  );

  return (
    <li data-slot="sidebar-item" className="list-none">
      {href ? (
        <a
          href={disabled ? undefined : href}
          aria-current={active ? 'page' : undefined}
          aria-disabled={disabled || undefined}
          aria-description={attention ? '需要关注' : undefined}
          className={itemClass}
          onClick={handleClick}
        >
          {content}
        </a>
      ) : (
        <button
          type="button"
          disabled={disabled}
          aria-current={active ? 'page' : undefined}
          aria-description={attention ? '需要关注' : undefined}
          className={itemClass}
          onClick={handleClick}
        >
          {content}
        </button>
      )}
    </li>
  );
});
