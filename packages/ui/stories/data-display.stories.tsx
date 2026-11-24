import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  CodeBlock,
  Collapsible,
  ConversationMarkdown,
  ConversationToolDetails,
  CopyButton,
  DiffViewer,
  DurationText,
  FormattedNumber,
  Image,
  Link,
  PathText,
  PropertyList,
  PropertyRow,
  RelativeTime,
  RunStatus,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TruncatedText,
} from '@batonai/ui/components';
import { FileText, RotateCcw } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import claudeLogo from '../src/icons/assets/claude.svg';
import { CatalogPage, CatalogPanel } from './catalog-layout';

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
  { label: '不足 1 秒', ms: 420 },
  { label: '秒级', ms: 12_000 },
  { label: '分秒两级', ms: 83_000 },
  { label: '时分两级', ms: 7_530_000 },
  { label: '天时两级', ms: 97_200_000 },
  { label: '空值', ms: null },
] as const;

const numberExamples = [
  { label: '千位分隔', value: 12345, format: 'default' as const },
  { label: '缩写前的上限', value: 999, format: 'compact' as const },
  { label: '千位缩写', value: 1248, format: 'compact' as const },
  { label: '百万缩写', value: 2_540_000, format: 'compact' as const },
  { label: '百分比', value: 0.1256, format: 'percent' as const },
  { label: '有效 0 值', value: 0, format: 'compact' as const },
  { label: '空值', value: null, format: 'compact' as const },
] as const;

const runRows = [
  {
    id: 'run_8f3a2c1d9e0b47a1',
    status: 'completed' as const,
    summary: '更新运行用量格式，检查空值、千位缩写和完整数值在窄容器中的显示',
    path: '/Users/alice/workspace/batonai/packages/ui/src/components/formatted-number/formatted-number.tsx',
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

const featuredRun = runRows[0];
const formatPath = '/Users/alice/workspace/batonai/packages/ui/src/format.ts';
const sourceFile = 'format.ts';
const usageSource = [
  'export function summarizeUsage(',
  '  total: number | null,',
  ') {',
  '  return {',
  '    display: formatCompactNumber(total),',
  '    exact: formatNumber(total),',
  '  };',
  '}',
].join('\n');
const usagePatch = [
  `--- a/${sourceFile}`,
  `+++ b/${sourceFile}`,
  '@@ -1,7 +1,8 @@',
  ' export function summarizeUsage(',
  '   total: number | null,',
  ' ) {',
  '   return {',
  '-    display: formatNumber(total),',
  '+    display: formatCompactNumber(total),',
  '+    exact: formatNumber(total),',
  '   };',
  ' }',
].join('\n');

function RunProperties() {
  const [narrow, setNarrow] = useState(true);
  const showNarrow = usePersistCallback(() => setNarrow(true));
  const showWide = usePersistCallback(() => setNarrow(false));

  return (
    <div className="grid min-w-0 content-start gap-4 @min-[40rem]:grid-cols-2 @min-[58rem]:grid-cols-1">
      <div className="[&_dl]:divide-y [&_dl]:divide-divider">
        <PropertyList density="compact">
          <PropertyRow
            label="状态"
            density="compact"
            value={<RunStatus status={featuredRun.status} />}
          />
          <PropertyRow
            label="完成时间"
            density="compact"
            value={<RelativeTime value={featuredRun.finishedAt} now={now} />}
          />
          <PropertyRow
            label="耗时"
            density="compact"
            value={<DurationText ms={featuredRun.durationMs} />}
          />
          <PropertyRow
            label="用量"
            density="compact"
            value={<FormattedNumber value={featuredRun.tokens} format="compact" />}
          />
          <PropertyRow
            label="说明"
            density="compact"
            value={<TruncatedText text={featuredRun.summary} />}
          />
          <PropertyRow label="备注" density="compact" />
        </PropertyList>
      </div>
      <div className="grid min-w-0 content-start gap-2 border-t border-divider pt-3 @min-[40rem]:border-t-0 @min-[40rem]:pt-0 @min-[58rem]:border-t @min-[58rem]:pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-label font-medium">编号与路径</h3>
          <fieldset className="flex items-center gap-1">
            <legend className="sr-only">路径容器宽度</legend>
            <Button
              size="xs"
              variant={narrow ? 'selected' : 'ghost'}
              aria-pressed={narrow}
              onClick={showNarrow}
            >
              240 px
            </Button>
            <Button
              size="xs"
              variant={narrow ? 'ghost' : 'selected'}
              aria-pressed={!narrow}
              onClick={showWide}
            >
              满宽
            </Button>
          </fieldset>
        </div>
        <dl className={`grid min-w-0 gap-2 text-caption ${narrow ? 'max-w-60' : ''}`}>
          <div className="min-w-0">
            <dt className="text-muted-foreground">运行编号</dt>
            <dd className="flex min-w-0 items-center gap-1">
              <PathText value={featuredRun.id} copyLabel="复制运行编号" />
              <CopyButton
                value={`https://batonai.local/runs/${featuredRun.id}`}
                label="复制运行链接"
                size="icon-xs"
              />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">显示组件</dt>
            <dd className="min-w-0">
              <PathText value={featuredRun.path} copyLabel="复制路径" />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-muted-foreground">格式化模块</dt>
            <dd className="min-w-0">
              <PathText value={formatPath} copyVisibility="hover" copyLabel="复制路径" />
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function RunOutput() {
  return (
    <div className="grid min-w-0 content-start gap-3">
      <ConversationMarkdown text="在 `format.ts` 中缩写用量，同时保留完整数值供查看。" />
      <Collapsible
        title="查看源代码"
        icon={<FileText />}
        summary={<span className="font-mono">{sourceFile}</span>}
        appearance="log-entry"
      >
        <CodeBlock code={usageSource} title={sourceFile} highlightLine={5} appearance="log" />
      </Collapsible>
      <Collapsible title="代码差异" appearance="plain" defaultOpen>
        <DiffViewer patch={usagePatch} />
      </Collapsible>
      <ConversationToolDetails
        title="校验输出"
        command="pnpm --filter @batonai/ui test"
        output={'✓ 格式化数字（5 项）\n✓ 路径和复制（4 项）'}
        summary={<DurationText ms={12_000} />}
      />
    </div>
  );
}

function DataFormatMatrix() {
  return (
    <div className="grid gap-5 @min-[40rem]:grid-cols-2 @min-[48rem]:grid-cols-3">
      <Table aria-label="时间格式">
        <thead>
          <TableRow>
            <TableHead>时间场景</TableHead>
            <TableHead>显示</TableHead>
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
            <TableHead>显示</TableHead>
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
            <TableHead>显示</TableHead>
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
          <TableHead>说明</TableHead>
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
  const [revision, setRevision] = useState(0);
  const reset = usePersistCallback(() => setRevision((value) => value + 1));

  return (
    <CatalogPage
      title="数据展示"
      actions={
        <Button variant="ghost" size="sm" onClick={reset}>
          <RotateCcw aria-hidden="true" />
          重置样例
        </Button>
      }
    >
      <CatalogPanel title="运行明细">
        <div
          key={revision}
          className="catalog-panel-body grid min-w-0 gap-5 @min-[58rem]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] forced-colors:[&_button[aria-pressed=true]]:underline"
        >
          <RunProperties />
          <div className="min-w-0 border-t border-divider pt-4 @min-[58rem]:border-s @min-[58rem]:border-t-0 @min-[58rem]:ps-5 @min-[58rem]:pt-0">
            <RunOutput />
          </div>
        </div>
      </CatalogPanel>
      <CatalogPanel title="格式对照">
        <DataFormatMatrix key={revision} />
      </CatalogPanel>
      <CatalogPanel title="运行记录">
        <RunTableScenario key={revision} />
      </CatalogPanel>
      <CatalogPanel title="图片与链接">
        <div className="flex items-center gap-3 border-t border-border py-2">
          <Image src={claudeLogo} alt="Claude 标识" width={32} height={32} />
          <Link
            href="https://platform.claude.com/docs/en/manage-claude/oauth-apps/branding-samples"
            target="_blank"
          >
            查看品牌素材
          </Link>
        </div>
      </CatalogPanel>
    </CatalogPage>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <DataDisplayWorkbench /> };
