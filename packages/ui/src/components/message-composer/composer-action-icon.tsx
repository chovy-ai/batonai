import { memo } from 'react';
import { ArrowUp, Square } from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';

const layer =
  'col-start-1 row-start-1 motion-safe:transition-[opacity,scale] motion-safe:duration-(--baton-duration-micro) motion-safe:ease-micro';

/** Keeps both glyphs mounted so send/stop reversals crossfade within the fixed button. */
export const ComposerActionIcon = memo(function ComposerActionIcon({
  pending,
  stopping,
  primary,
  comment,
}: {
  pending: boolean;
  stopping: boolean;
  primary: boolean;
  comment: boolean;
}) {
  if (!primary) {
    return pending ? <Spinner size="sm" /> : null;
  }
  return (
    <span
      aria-hidden="true"
      className={cn('grid place-items-center', comment ? 'size-3.5' : 'size-4')}
    >
      <span className={cn(layer, (pending || stopping) && 'scale-92 opacity-0')}>
        <ArrowUp size={16} className={comment ? 'size-3.5' : 'size-4'} />
      </span>
      <span className={cn(layer, (pending || !stopping) && 'scale-92 opacity-0')}>
        <Square size={12} fill="currentColor" className="size-3" />
      </span>
      {pending && (
        <span className={layer}>
          <Spinner size="sm" />
        </span>
      )}
    </span>
  );
});
