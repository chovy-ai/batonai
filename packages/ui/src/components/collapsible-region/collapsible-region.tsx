import { memo, type ReactNode } from 'react';

/** A grid-height disclosure that keeps its children stationary during expansion. */
export const CollapsibleRegion = memo(function CollapsibleRegion({
  open,
  children,
  id,
}: {
  readonly open: boolean;
  readonly children: ReactNode;
  readonly id?: string;
}) {
  return (
    <div
      id={id}
      data-slot="collapsible-region"
      data-state={open ? 'open' : 'closed'}
      aria-hidden={!open || undefined}
      inert={!open}
      className={`grid motion-safe:transition-[grid-template-rows] motion-safe:duration-(--baton-duration-tree) motion-safe:ease-panel ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
});
