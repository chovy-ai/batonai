import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface Props {
  readonly title: string;
  readonly open: boolean;
  readonly width: number | '100%';
  readonly padding?: 'default' | 'none';
  readonly surface?: 'sidebar' | 'canvas';
  readonly children: ReactNode;
}

export const DetailInspectorPane = memo(function DetailInspectorPane({
  title,
  open,
  width,
  padding = 'default',
  surface = 'sidebar',
  children,
}: Props) {
  return (
    <aside
      data-slot="detail-inspector"
      data-collapsed={!open || undefined}
      aria-label={title}
      aria-hidden={!open || undefined}
      inert={!open}
      style={{ width: open ? width : 0 }}
      className={cn(
        'flex h-full shrink-0 flex-col overflow-hidden motion-safe:transition-[width,opacity] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
        surface === 'canvas' ? 'bg-background' : 'bg-sidebar',
        open ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div
        style={{ width }}
        className={cn(
          'baton-scrollbar flex h-full min-h-0 flex-col overflow-y-auto overscroll-contain',
          padding === 'default' && 'p-3',
        )}
      >
        {children}
      </div>
    </aside>
  );
});
