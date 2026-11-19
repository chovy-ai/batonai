import { memo, type ReactNode } from 'react';

interface KbdProps {
  children: ReactNode;
}

export const Kbd = memo(function Kbd({ children }: KbdProps) {
  return (
    <kbd
      data-slot="kbd"
      className="inline-flex min-h-5 items-center rounded-sm border border-border bg-muted px-1 font-sans text-micro whitespace-nowrap text-muted-foreground"
    >
      {children}
    </kbd>
  );
});
