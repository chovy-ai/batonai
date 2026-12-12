import { memo } from 'react';
import type { CopyStatus } from '../../hooks/use-copy-feedback';
import { Check, CircleAlert, Copy, Ellipsis } from '../../icons';

export const CopyFeedbackIcon = memo(function CopyFeedbackIcon({
  status,
  idle = 'copy',
}: {
  status: CopyStatus;
  idle?: 'copy' | 'menu';
}) {
  if (status === 'copied') {
    return <Check aria-hidden="true" className="text-success-foreground" />;
  }
  if (status === 'error') {
    return <CircleAlert aria-hidden="true" className="text-destructive" />;
  }
  return idle === 'menu' ? <Ellipsis aria-hidden="true" /> : <Copy aria-hidden="true" />;
});
