import { memo, type ReactNode } from 'react';
import { Folder } from '../../icons';
import { cn } from '../../lib/cn';

export interface ComposerShellProps {
  readonly banner?: ReactNode;
  readonly triggerMenu?: ReactNode;
  readonly attachments?: ReactNode;
  readonly editor: ReactNode;
  readonly leadingActions?: ReactNode;
  readonly trailingActions?: ReactNode;
  readonly cwd?: string;
  readonly className?: string;
}

export const ComposerShell = memo(function ComposerShell({
  banner,
  triggerMenu,
  attachments,
  editor,
  leadingActions,
  trailingActions,
  cwd,
  className,
}: ComposerShellProps) {
  return (
    <div
      data-slot="composer-shell"
      className={cn('relative mx-auto w-full max-w-[44rem]', className)}
    >
      {triggerMenu}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-input bg-card shadow-xs transition-colors focus-within:border-ring">
        {banner ? (
          <div className="border-b border-border bg-muted/40 px-3 py-1.5 text-xs">{banner}</div>
        ) : null}
        {attachments}
        {editor}
        <div className="flex items-center justify-between gap-2 px-2.5 pt-1 pb-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1">{leadingActions}</div>
          <div className="flex shrink-0 items-center gap-1.5">{trailingActions}</div>
        </div>
      </div>
      {cwd ? (
        <div className="mt-1.5 flex items-center gap-1.5 px-1 text-2xs text-muted-foreground">
          <Folder className="size-3 shrink-0" aria-hidden />
          <span className="truncate font-mono">{cwd}</span>
        </div>
      ) : null}
    </div>
  );
});
