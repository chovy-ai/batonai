import { Button } from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import type { ReactNode } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

interface ComponentWorkbenchProps {
  title: string;
  preview: ReactNode;
  onReset: () => void;
  matrix: ReactNode;
  scenario: ReactNode;
  children?: ReactNode;
}

export function ComponentWorkbench({
  title,
  preview,
  onReset,
  matrix,
  scenario,
  children,
}: ComponentWorkbenchProps) {
  return (
    <CatalogPage
      title={title}
      actions={
        <Button variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw aria-hidden="true" />
          重置样例
        </Button>
      }
    >
      <CatalogPanel title="交互预览">
        <div className="catalog-panel-body">{preview}</div>
      </CatalogPanel>
      <CatalogPanel title="状态对照">
        <div className="catalog-panel-flow">{matrix}</div>
      </CatalogPanel>
      {children}
      <CatalogPanel title="实际场景">
        <div className="catalog-panel-flow">{scenario}</div>
      </CatalogPanel>
    </CatalogPage>
  );
}

export function WorkbenchMatrix({
  examples,
}: {
  examples: readonly { label: string; sample: ReactNode }[];
}) {
  return (
    <dl className="catalog-matrix grid gap-px @min-[32rem]:grid-cols-2 @min-[48rem]:grid-cols-3">
      {examples.map(({ label, sample }) => (
        <div key={label} className="min-w-0 bg-background p-3">
          <dt className="mb-2 text-caption text-muted-foreground">{label}</dt>
          <dd className="min-w-0">{sample}</dd>
        </div>
      ))}
    </dl>
  );
}
