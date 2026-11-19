import type { ReactNode } from 'react';
import './component-preview.css';

export function ComponentPreview({
  title,
  component,
  children,
}: {
  title: string;
  component: string;
  children: ReactNode;
}) {
  return (
    <div className="component-preview">
      <main className="component-preview-canvas">
        <header className="component-preview-heading">
          <p>
            基础组件 <span aria-hidden="true">/</span> {component}
          </p>
          <h1>{title}</h1>
        </header>
        {children}
      </main>
    </div>
  );
}
