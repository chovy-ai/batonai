import type { ReactNode } from 'react';

export function ComponentPreviewPanel({
  title,
  label,
  children,
}: {
  title: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <section className="component-preview-frame" aria-label={label}>
      <header className="component-preview-frame-header">
        <h2>
          <span className="component-preview-dot" aria-hidden="true" />
          {title}
        </h2>
        <span className="component-preview-theme">
          <span>亮色</span>
          <span>暗色</span>
        </span>
      </header>
      {children}
    </section>
  );
}
