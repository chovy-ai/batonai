import type { ReactNode } from 'react';

export function CatalogPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="catalog-page @container">
      <header className="catalog-header">
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      {children}
    </main>
  );
}

export function CatalogPanel({
  title,
  source,
  children,
}: {
  title: string;
  source: string;
  children: ReactNode;
}) {
  return (
    <section className="catalog-panel" aria-label={title}>
      <header className="catalog-panel-header">
        <h2>{title}</h2>
        <code>{source}</code>
      </header>
      {children}
    </section>
  );
}
