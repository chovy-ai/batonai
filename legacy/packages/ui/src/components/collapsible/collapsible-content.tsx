import { Collapsible as Primitive } from 'radix-ui';
import { memo, type ReactNode } from 'react';
import { useDisclosurePresence } from '../../hooks/use-disclosure-presence';

export const CollapsibleContent = memo(function CollapsibleContent({
  open,
  className,
  children,
}: {
  readonly open: boolean;
  readonly className: string;
  readonly children: ReactNode;
}) {
  const present = useDisclosurePresence(open);
  return (
    <Primitive.Content
      forceMount
      data-slot="collapsible-content"
      inert={!open}
      aria-hidden={!open}
      className="grid min-w-0 grid-rows-[0fr] text-body opacity-0 motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel data-[state=open]:grid-rows-[1fr] data-[state=open]:opacity-100"
    >
      <div className="min-h-0 overflow-hidden">
        <div className={className}>{present && children}</div>
      </div>
    </Primitive.Content>
  );
});
