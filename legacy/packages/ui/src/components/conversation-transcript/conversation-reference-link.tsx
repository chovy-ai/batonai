import { memo } from 'react';
import { FileText } from '../../icons';
import { cn } from '../../lib/cn';

/** A saved path or conversation reference keeps its target independent from the visible label. */
export const ConversationReferenceLink = memo(function ConversationReferenceLink({
  kind,
  label,
  onOpen,
}: {
  readonly kind: 'path' | 'session';
  readonly label: string;
  readonly onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-slot="conversation-reference-link"
      data-kind={kind}
      className={cn(
        'inline-flex h-6 max-w-full items-center gap-1.25 text-info-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        kind === 'session'
          ? 'w-[calc-size(max-content,round(nearest,size,1px))] rounded-(--baton-radius-inline-reference) bg-accent-surface px-2 text-stream-timestamp font-semibold text-accent-subtle'
          : 'font-mono text-caption',
      )}
    >
      {kind === 'path' && <FileText size={14} className="shrink-0" aria-hidden="true" />}
      <span className={cn('truncate', kind === 'session' && 'w-[calc(100%_+_0.5px)] shrink-0')}>
        {kind === 'session' ? '@' : ''}
        {label}
      </span>
    </button>
  );
});
