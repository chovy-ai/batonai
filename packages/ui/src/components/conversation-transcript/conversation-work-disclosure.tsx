import { memo, type ReactNode } from 'react';
import { useDisclosurePresence } from '../../hooks/use-disclosure-presence';
import { cn } from '../../lib/cn';

/** Retains revealed work while folding; hidden controls cannot receive focus. */
export const ConversationWorkDisclosure = memo(function ConversationWorkDisclosure({
  id,
  open,
  children,
}: {
  readonly id?: string;
  readonly open: boolean;
  readonly children: ReactNode;
}) {
  const present = useDisclosurePresence(open);
  return (
    <div
      id={id}
      data-slot="conversation-work-disclosure"
      inert={!open}
      aria-hidden={!open}
      className={cn(
        'grid min-w-0 self-start motion-safe:transition-[grid-template-rows,opacity,margin] motion-safe:duration-(--baton-duration-panel) motion-safe:ease-panel',
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
      )}
    >
      <div className="min-h-0 overflow-hidden">{present && children}</div>
    </div>
  );
});
