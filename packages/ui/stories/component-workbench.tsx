import { Button, CodeBlock } from '@batonai/ui/components';
import { PanelRightClose, PanelRightOpen, RotateCcw } from '@batonai/ui/icons';
import { type ReactNode, useId, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';

interface ComponentWorkbenchProps {
  title: string;
  description: string;
  source: string;
  preview: ReactNode;
  status: string;
  inspector: ReactNode;
  onReset: () => void;
  matrix: ReactNode;
  scenario: ReactNode;
  code: string;
  specification: string;
}

export function ComponentWorkbench({
  title,
  description,
  source,
  preview,
  status,
  inspector,
  onReset,
  matrix,
  scenario,
  code,
  specification,
}: ComponentWorkbenchProps) {
  const id = useId();
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const toggle = () => setInspectorOpen((open) => !open);

  return (
    <CatalogPage title={title} description={description}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-label text-muted-foreground">
          {status}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw aria-hidden="true" />
            重置样例
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-expanded={inspectorOpen}
            aria-controls={id}
            onClick={toggle}
          >
            {inspectorOpen ? (
              <PanelRightClose aria-hidden="true" />
            ) : (
              <PanelRightOpen aria-hidden="true" />
            )}
            {inspectorOpen ? '收起检查器' : '展开检查器'}
          </Button>
        </div>
      </div>
      <div
        className={
          inspectorOpen
            ? 'grid min-w-0 items-start gap-4 @min-[48rem]:grid-cols-[minmax(0,1fr)_15rem]'
            : 'min-w-0'
        }
      >
        <CatalogPanel title="交互预览" source={source}>
          <div className="catalog-panel-body">{preview}</div>
        </CatalogPanel>
        <aside id={id} hidden={!inspectorOpen} aria-label="检查器">
          <CatalogPanel title="检查器" source="预览设置">
            <div className="catalog-panel-body grid gap-4">{inspector}</div>
          </CatalogPanel>
        </aside>
      </div>
      <div className="mt-4 grid min-w-0 gap-4">
        <CatalogPanel title="状态对照" source={source}>
          <div className="catalog-panel-body">{matrix}</div>
        </CatalogPanel>
        <CatalogPanel title="实际场景" source="BatonAI">
          <div className="catalog-panel-body">{scenario}</div>
        </CatalogPanel>
        <CatalogPanel title="用法与代码" source="@batonai/ui/components">
          <div className="catalog-panel-body grid gap-3">
            <p className="text-label text-muted-foreground">{specification}</p>
            <CodeBlock title="示例 TSX" code={code} />
          </div>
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
