import {
  Button,
  CopyButton,
  DurationText,
  FormattedNumber,
  Image,
  Link,
  PathText,
  RelativeTime,
  RunStatus,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TruncatedText,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import claudeLogo from '../src/icons/assets/claude.svg';
import { CatalogPanel } from './catalog-layout';
import { ComponentWorkbench } from './component-workbench';

const meta = { title: 'Components/Data Display', tags: ['catalog'] } satisfies Meta;
export default meta;

const now = new Date(2026, 10, 19, 15, 0, 0);

const timeExamples = [
  { label: '刚刚', value: new Date(2026, 10, 19, 14, 59, 40) },
  { label: '分钟前', value: new Date(2026, 10, 19, 14, 55, 0) },
  { label: '小时前', value: new Date(2026, 10, 19, 12, 0, 0) },
  { label: '昨天', value: new Date(2026, 10, 18, 14, 20, 0) },
  { label: '7 天内', value: new Date(2026, 10, 16, 9, 15, 0) },
  { label: '同年更早', value: new Date(2026, 10, 10, 18, 30, 0) },
  { label: '跨年', value: new Date(2025, 10, 18, 11, 5, 0) },
  { label: '空值', value: null },
] as const;

const durationExamples = [
  { label: '0 秒', ms: 0 },
  { label: '不足 1 秒（悬停看毫秒）', ms: 420 },
  { label: '秒级', ms: 12_000 },
  { label: '分秒两级', ms: 83_000 },
  { label: '时分两级（悬停看精确）', ms: 7_530_000 },
  { label: '天时两级', ms: 97_200_000 },
  { label: '空值', ms: null },
] as const;

const numberExamples = [
  { label: '千位分隔', value: 12345, format: 'default' as const },
  { label: '999 以下不缩写', value: 999, format: 'compact' as const },
  { label: '缩写（悬停看精确值）', value: 1248, format: 'compact' as const },
  { label: '百万缩写', value: 2_540_000, format: 'compact' as const },
  { label: '百分比（最多一位小数）', value: 0.1256, format: 'percent' as const },
  { label: '有效 0 值', value: 0, format: 'compact' as const },
  { label: '空值', value: null, format: 'compact' as const },
] as const;

const runRows = [
  {
    id: 'run_8f3a2c1d9e0b47a1',
    status: 'completed' as const,
    summary: '更新共享 UI 基础控件与数据展示组件并补齐 Storybook 亮暗主题验收用例',
    path: '/Users/alice/workspace/batonai/packages/ui/src/components/date-range-picker/date-range-picker.tsx',
    tokens: 18_420,
    durationMs: 83_000,
    finishedAt: new Date(2026, 10, 19, 14, 55, 0),
  },
  {
    id: 'run_2c91e40ab7f113d8',
    status: 'running' as const,
    summary: '检查边界规则',
    path: '/Users/alice/workspace/batonai/scripts/arch/ui-boundaries.mjs',
    tokens: 940,
    durationMs: 12_000,
    finishedAt: null,
  },
  {
    id: 'run_7a04d88cf3129e04',
    status: 'failed' as const,
    summary: '同步本地服务协议定义并验证破坏性变更检查结果',
    path: null,
    tokens: null,
    durationMs: 7_530_000,
    finishedAt: new Date(2026, 10, 18, 14, 20, 0),
  },
] as const;

function PathAndCopyPreview({ onCopy }: { onCopy: (value: string) => void }) {
  const [narrow, setNarrow] = useState(true);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="xs"
          variant={narrow ? 'selected' : 'outline'}
          aria-pressed={narrow}
          onClick={() => setNarrow(true)}
        >
          窄容器（240 px）
        </Button>
        <Button
          size="xs"
          variant={!narrow ? 'selected' : 'outline'}
          aria-pressed={!narrow}
          onClick={() => setNarrow(false)}
        >
          宽容器（满宽）
        </Button>
      </div>
      <div className={narrow ? 'grid max-w-60 gap-2.5' : 'grid max-w-full gap-2.5'}>
        <PathText
          value="/Users/alice/workspace/batonai/packages/ui/src/components/date-range-picker/date-range-picker.tsx"
          copyLabel="复制路径"
        />
        <PathText value="run_8f3a2c1d9e0b47a1" copyLabel="复制运行编号" />
        <PathText
          value="/Users/alice/workspace/batonai/packages/ui/src/format.ts"
          copyVisibility="hover"
          copyLabel="复制路径"
        />
        <PathText value={null} />
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
        <span className="text-caption text-muted-foreground">复制操作</span>
        <CopyButton
          value="https://batonai.local/runs/run_8f3a2c1d9e0b47a1"
          label="复制链接"
          size="icon-xs"
          onCopied={onCopy}
        />
        <CopyButton
          value="run_8f3a2c1d9e0b47a1"
          label="复制编号"
          size="icon-sm"
          variant="outline"
          onCopied={onCopy}
        />
      </div>
    </div>
  );
}

function DataFormatMatrix() {
  return (
    <div className="grid gap-5 @min-[48rem]:grid-cols-3">
      <Table aria-label="时间格式">
        <thead>
          <TableRow>
            <TableHead>时间场景</TableHead>
            <TableHead>展示（悬停完整时间）</TableHead>
          </TableRow>
        </thead>
        <tbody>
          {timeExamples.map((item) => (
            <TableRow key={item.label}>
              <TableHead scope="row">{item.label}</TableHead>
              <TableCell>
                <RelativeTime value={item.value} now={now} />
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>

      <Table aria-label="耗时格式">
        <thead>
          <TableRow>
            <TableHead>耗时场景</TableHead>
            <TableHead>展示（最多两级）</TableHead>
          </TableRow>
        </thead>
        <tbody>
          {durationExamples.map((item) => (
            <TableRow key={item.label}>
              <TableHead scope="row">{item.label}</TableHead>
              <TableCell>
                <DurationText ms={item.ms} />
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>

      <Table aria-label="数字格式">
        <thead>
          <TableRow>
            <TableHead>数字场景</TableHead>
            <TableHead>展示</TableHead>
          </TableRow>
        </thead>
        <tbody>
          {numberExamples.map((item) => (
            <TableRow key={item.label}>
              <TableHead scope="row">{item.label}</TableHead>
              <TableCell>
                <FormattedNumber value={item.value} format={item.format} />
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

function RunTableScenario() {
  return (
    <Table aria-label="运行记录数据展示示例">
      <thead>
        <TableRow>
          <TableHead>运行编号</TableHead>
          <TableHead>状态</TableHead>
          <TableHead>说明（单行截断）</TableHead>
          <TableHead>产物路径</TableHead>
          <TableHead>用量</TableHead>
          <TableHead>耗时</TableHead>
          <TableHead>完成时间</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {runRows.map((row) => (
          <TableRow key={row.id}>
            <TableCell>
              <div className="max-w-36">
                <PathText value={row.id} copyLabel="复制运行编号" copyVisibility="hover" />
              </div>
            </TableCell>
            <TableCell>
              <RunStatus status={row.status} />
            </TableCell>
            <TableCell>
              <div className="max-w-48">
                <TruncatedText text={row.summary} />
              </div>
            </TableCell>
            <TableCell>
              <div className="max-w-44">
                <PathText value={row.path} copyLabel="复制路径" copyVisibility="hover" />
              </div>
            </TableCell>
            <TableCell>
              <FormattedNumber value={row.tokens} format="compact" />
            </TableCell>
            <TableCell>
              <DurationText ms={row.durationMs} />
            </TableCell>
            <TableCell>
              <RelativeTime value={row.finishedAt} now={now} />
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

function DataDisplayWorkbench() {
  const [lastCopied, setLastCopied] = useState('');
  const [revision, setRevision] = useState(0);

  return (
    <ComponentWorkbench
      title="数据展示"
      status={lastCopied && `已复制「${lastCopied}」`}
      onReset={() => {
        setLastCopied('');
        setRevision((value) => value + 1);
      }}
      preview={<PathAndCopyPreview key={revision} onCopy={setLastCopied} />}
      matrix={<DataFormatMatrix key={revision} />}
      scenario={<RunTableScenario key={revision} />}
    >
      <CatalogPanel title="单行截断对比">
        <dl className="catalog-panel-body max-w-sm divide-y divide-border">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
            <dt className="col-start-2 row-start-1 text-caption text-muted-foreground">长文本</dt>
            <dd className="col-start-1 row-start-1 min-w-0">
              <TruncatedText text="发布前检查共享控件的键盘焦点与移动端布局" />
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
            <dt className="col-start-2 row-start-1 text-caption text-muted-foreground">短文本</dt>
            <dd className="col-start-1 row-start-1 min-w-0">
              <TruncatedText text="验收完成" />
            </dd>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2">
            <dt className="col-start-2 row-start-1 text-caption text-muted-foreground">空值</dt>
            <dd className="col-start-1 row-start-1 min-w-0">
              <TruncatedText text={null} />
            </dd>
          </div>
        </dl>
      </CatalogPanel>
      <CatalogPanel title="图片与链接">
        <div className="catalog-panel-body flex items-center gap-3">
          <Image src={claudeLogo} alt="Claude 标识" width={32} height={32} />
          <Link
            href="https://platform.claude.com/docs/en/manage-claude/oauth-apps/branding-samples"
            target="_blank"
          >
            查看品牌素材
          </Link>
        </div>
      </CatalogPanel>
    </ComponentWorkbench>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <DataDisplayWorkbench /> };
