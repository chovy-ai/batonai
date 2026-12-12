import { Progress, RunStatus, Table, TableCell, TableHead, TableRow } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { RunDetailsOutput } from './run-details-output';
import { RunScenario } from './run-details-scenario';
import { completedAttempt, runStatuses } from './run-details-status';
import { RunDetailsSummary } from './run-details-summary';

const meta = { title: 'Components/Run Details', tags: ['catalog'] } satisfies Meta;
export default meta;

const referenceTime = new Date('2026-11-23T14:34:00+08:00');

const progressStates = [
  { label: '不确定进度', value: null },
  { label: '尚未开始', value: 0 },
  { label: '部分完成', value: 42 },
  { label: '全部完成', value: 100 },
];

function RunStatusMatrix() {
  return (
    <Table aria-label="运行状态与可用操作对照表">
      <thead>
        <TableRow>
          <TableHead>状态</TableHead>
          <TableHead>详情信息</TableHead>
          <TableHead>可用操作</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {Object.values(runStatuses).map((example) => (
          <TableRow key={example.status}>
            <TableHead scope="row">
              <RunStatus status={example.status} />
            </TableHead>
            <TableCell>{example.detail}</TableCell>
            <TableCell>{example.actions}</TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

function ProgressMatrix() {
  return (
    <Table aria-label="条状和环状进度样式对照表">
      <thead>
        <TableRow>
          <TableHead>状态</TableHead>
          <TableHead>条状</TableHead>
          <TableHead>环状</TableHead>
          <TableHead>行内环状</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {progressStates.map(({ label, value }) => (
          <TableRow key={label}>
            <TableHead scope="row">{label}</TableHead>
            <TableCell>
              <div className="min-w-24">
                <Progress label="单步进度" value={value} />
              </div>
            </TableCell>
            <TableCell>
              <Progress label="总进度" value={value} variant="ring" />
            </TableCell>
            <TableCell>
              <Progress label="总进度" value={value} variant="inline-ring" />
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

function RunDetailsWorkbench() {
  return (
    <CatalogPage title="运行详情">
      <div className="grid min-w-0 gap-4">
        <div className="catalog-panels">
          <CatalogPanel title="发布预览">
            <div className="catalog-panel-body">
              <RunScenario />
            </div>
          </CatalogPanel>
          <CatalogPanel title="步骤与输出">
            <div className="catalog-panel-body grid gap-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-body font-medium">构建与发布</h3>
                <RunStatus status="completed" />
              </div>
              <RunDetailsSummary attempt={completedAttempt} referenceTime={referenceTime} />
              <RunDetailsOutput attempt={completedAttempt} defaultOpen showArtifactLog />
            </div>
          </CatalogPanel>
        </div>
        <CatalogPanel title="运行状态">
          <div className="catalog-panel-body">
            <RunStatusMatrix />
          </div>
        </CatalogPanel>
        <CatalogPanel title="进度样式">
          <div className="catalog-panel-body">
            <div className="mb-3 px-3">
              <Progress label="上下文用量" value={32} variant="inline-ring" />
            </div>
            <ProgressMatrix />
          </div>
        </CatalogPanel>
      </div>
    </CatalogPage>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <RunDetailsWorkbench /> };
