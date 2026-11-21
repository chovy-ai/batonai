import type { ReactNode } from 'react';

export function CatalogPage({
  title,
  actions,
  className = '',
  children,
}: {
  title: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <main className={`catalog-page @container ${className}`.trim()}>
      <header
        className={
          actions
            ? 'catalog-header flex flex-wrap items-center justify-between gap-x-4 gap-y-2'
            : 'catalog-header'
        }
      >
        <h1>{title}</h1>
        {actions}
      </header>
      {children}
    </main>
  );
}

export function CatalogPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="catalog-panel" aria-label={title}>
      <header className="catalog-panel-header">
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}
