import { Button } from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import type { ReactNode } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

interface ComponentWorkbenchProps {
  title: string;
  preview: ReactNode;
  status?: string;
  onReset: () => void;
  matrix: ReactNode;
  scenario: ReactNode;
  children?: ReactNode;
}

export function ComponentWorkbench({
  title,
  preview,
  status,
  onReset,
  matrix,
  scenario,
  children,
}: ComponentWorkbenchProps) {
  return (
    <CatalogPage title={title}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {status && (
          <p role="status" className="text-label text-muted-foreground">
            {status}
          </p>
        )}
        <div className="ml-auto">
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw aria-hidden="true" />
            重置样例
          </Button>
        </div>
      </div>
      <CatalogPanel title="交互预览">
        <div className="catalog-panel-body">{preview}</div>
      </CatalogPanel>
      <div className="mt-4 grid min-w-0 gap-4">
        <CatalogPanel title="状态对照">
          <div className="catalog-panel-body">{matrix}</div>
        </CatalogPanel>
        {children}
        <CatalogPanel title="实际场景">
          <div className="catalog-panel-body">{scenario}</div>
        </CatalogPanel>
      </div>
    </CatalogPage>
  );
}

export function WorkbenchMatrix({
  examples,
}: {
  examples: readonly { label: string; sample: ReactNode }[];
}) {
  return (
    <dl className="grid gap-3 @min-[32rem]:grid-cols-2 @min-[48rem]:grid-cols-3">
      {examples.map(({ label, sample }) => (
        <div key={label} className="min-w-0 rounded-lg border border-border bg-card p-3">
          <dt className="mb-2 text-caption text-muted-foreground">{label}</dt>
          <dd className="min-w-0">{sample}</dd>
        </div>
      ))}
    </dl>
  );
}
