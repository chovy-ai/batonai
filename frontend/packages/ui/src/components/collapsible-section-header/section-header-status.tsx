import { memo, type ReactNode } from 'react';

export const SectionHeaderStatus = memo(function SectionHeaderStatus({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <span className="shrink-0 text-3xs leading-none text-destructive-foreground">{children}</span>
  );
});
