import { memo, type ReactNode } from 'react';

export interface PropertyListProps {
  title?: string;
  children: ReactNode;
}

export const PropertyList = memo(function PropertyList({ title, children }: PropertyListProps) {
  return (
    <section data-slot="property-list" className="grid gap-1.5">
      {title && <h3 className="px-2 text-caption font-medium text-muted-foreground">{title}</h3>}
      <dl className="grid gap-0.5">{children}</dl>
    </section>
  );
});
