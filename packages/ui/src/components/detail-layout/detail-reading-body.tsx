import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export const DetailReadingBody = memo(function DetailReadingBody({
  children,
  spacing,
}: {
  children: ReactNode;
  spacing: 'default' | 'roomy';
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-(--baton-reading-width)',
        spacing === 'default' && 'px-(--baton-page-padding-x) py-6',
      )}
    >
      {children}
    </div>
  );
});
