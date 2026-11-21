import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface PropertyListProps {
  title?: string;
  density?: 'default' | 'compact';
  children: ReactNode;
}

export const PropertyList = memo(function PropertyList({
  title,
  density = 'default',
  children,
}: PropertyListProps) {
  return (
    <section data-slot="property-list" className="grid gap-1.5">
      {title && <h3 className="px-2 text-caption font-medium text-muted-foreground">{title}</h3>}
      <dl className={cn('grid', density === 'default' && 'gap-0.5')}>{children}</dl>
    </section>
  );
});
