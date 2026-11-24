import { usePersistCallback } from '@batonai/ui';
import {
  Button,
  Card,
  CardContent,
  Collapsible,
  ConversationMarkdown,
  ConversationMessage,
  ConversationToolDetails,
  ConversationToolGroup,
  ConversationWorkToggle,
  RunStatus,
  type RunStatusValue,
} from '@batonai/ui/components';
import { Terminal } from '@batonai/ui/icons';
import { useId, useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { usePreviewTokens } from './preview-tokens';

const reply = `### 搜索结果为空

已在 \`search-results.tsx\` 补齐空结果提示。没有匹配项时，搜索框会保留已输入的关键词。

可以清除筛选恢复列表。搜索相关的 4 条测试均已通过。`;

function ConversationSpecimen() {
  const [open, setOpen] = useState(false);
  const workId = useId();

  return (
    <CatalogPanel title="对话样例">
      <div className="grid min-w-0 gap-4">
        <ConversationMessage label="用户消息" variant="bubble">
          <p>检查无搜索结果时的提示，补一条回归测试。</p>
        </ConversationMessage>
        <div>
          <ConversationWorkToggle
            label="总用时 11 秒"
            open={open}
            controls={workId}
            onOpenChange={setOpen}
          />
          <div id={workId} hidden={!open} className="space-y-1">
            <Collapsible title="思考" appearance="inline">
              <p className="text-muted-foreground">
                先检查空结果提示，再验证清除筛选后能否恢复列表。
              </p>
            </Collapsible>
            <ConversationToolGroup label="运行了命令" icon={<Terminal />}>
              <ConversationToolDetails
                title="验证搜索结果"
                command="pnpm test search-results"
                output="Tests  4 passed"
              />
            </ConversationToolGroup>
          </div>
        </div>
        <ConversationMessage label="智能体回复">
          <ConversationMarkdown text={reply} />
        </ConversationMessage>
      </div>
    </CatalogPanel>
  );
}

const tasks: readonly { label: string; owner: string; status: RunStatusValue }[] = [
  { label: '核对主题与组件状态', owner: '界面检查', status: 'completed' },
  { label: '验证本地服务连接', owner: '桌面联调', status: 'running' },
  { label: '整理安装包验收记录', owner: '发布准备', status: 'queued' },
  { label: '确认预览环境发布', owner: '发布审批', status: 'pending' },
  { label: '定位启动超时原因', owner: '连接诊断', status: 'failed' },
];

function TaskListSpecimen() {
  const [unfinishedOnly, setUnfinishedOnly] = useState(false);
  const visible = unfinishedOnly ? tasks.filter(({ status }) => status !== 'completed') : tasks;
  const toggle = usePersistCallback(() => setUnfinishedOnly((current) => !current));

  return (
    <CatalogPanel title="任务列表样例">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-body font-medium">桌面端首轮验收</h3>
          <p role="status" className="text-caption text-muted-foreground">
            显示 {visible.length} / {tasks.length} 项
          </p>
        </div>
        <Button
          variant={unfinishedOnly ? 'selected' : 'outline'}
          size="sm"
          aria-pressed={unfinishedOnly}
          onClick={toggle}
        >
          仅看未完成
        </Button>
      </div>
      <ul aria-label="桌面端验收任务" className="divide-y divide-border border-y border-border">
        {visible.map(({ label, owner, status }) => (
          <li className="flex items-center justify-between gap-3 py-2" key={label}>
            <div className="grid min-w-0 gap-0.5">
              <span className="text-body font-medium">{label}</span>
              <span className="text-caption text-muted-foreground">{owner}</span>
            </div>
            <RunStatus status={status} />
          </li>
        ))}
      </ul>
    </CatalogPanel>
  );
}

type TypeExample = readonly [
  role: string,
  example: string,
  size: string,
  className?: string,
  leading?: string,
];

const typeExamples: readonly TypeExample[] = [
  ['页面标题', '任务', 'display', 'font-medium tracking-tight'],
  ['卡片标题', '本地服务', 'heading', 'font-medium'],
  ['弹窗标题', '创建任务', 'heading', 'font-semibold', 'dialog-title'],
  ['文档二级标题', '运行记录', 'title', 'font-semibold'],
  ['分区与小标题', '关键交互', 'section', 'font-medium'],
  ['界面正文', '连接失败后可以重试。', 'body'],
  ['对话正文', '已补齐搜索结果为空时的提示。', 'message'],
  ['对话日志', '总用时 11 秒', 'caption', 'text-muted-foreground'],
  ['对话输入', '描述你想完成的工作', 'prompt'],
  ['窄屏触控输入', '描述你想完成的工作', 'prompt-touch', undefined, 'prompt'],
  ['代码块', 'pnpm test', 'code', 'font-mono'],
  ['密集标签', '负责人', 'label', 'font-medium'],
  ['辅助信息', '10:42 · 本地工作区', 'caption', 'text-muted-foreground'],
  ['代码块标题', 'TypeScript', 'meta', 'font-mono text-muted-foreground'],
  ['微型信息', '3 个任务', 'micro', 'text-muted-foreground'],
];

const specimenTokens = [
  ...typeExamples.flatMap(([, , size, , leading = size]) => [
    `--baton-type-${size}`,
    `--baton-leading-${leading}`,
  ]),
  '--baton-type-inline-code',
  '--baton-space-unit',
];
const spacingSteps = [1, 2, 3, 4, 6, 8];
const typeRow = 'col-span-full grid grid-cols-subgrid items-baseline py-1.5';

function scaledPixels(size = '', factor: number) {
  if (size.endsWith('px') && Number.isFinite(factor)) {
    return `${Number((Number.parseFloat(size) * factor).toFixed(3))}px`;
  }
}

export function VisualLanguagePreview() {
  const { values } = usePreviewTokens(specimenTokens);
  const spacing = Number.parseFloat(values['--baton-space-unit'] ?? '');
  const spacingLabel = (step: number) => (Number.isFinite(spacing) ? spacing * step : '—');
  const inlineCode = values['--baton-type-inline-code'] ?? '';
  const inlineCodeSize = inlineCode.endsWith('em')
    ? scaledPixels(values['--baton-type-message'], Number.parseFloat(inlineCode))
    : undefined;

  return (
    <CatalogPage title="文字与间距">
      <div className="mx-auto grid w-full min-w-0 max-w-(--baton-conversation-width) gap-6">
        <ConversationSpecimen />
        <CatalogPanel title="文字层级">
          <dl className="grid grid-cols-[minmax(6.5rem,auto)_minmax(0,1fr)] gap-x-3 divide-y divide-border border-y border-border @md:grid-cols-[8rem_minmax(0,1fr)]">
            {typeExamples.map(([role, example, size, className, leading = size]) => {
              const fontToken = `--baton-type-${size}`;
              const leadingToken = `--baton-leading-${leading}`;
              const fontSize = values[fontToken];
              const lineHeight = values[leadingToken];
              return (
                <div key={role} className={typeRow}>
                  <dt className="grid gap-0.5 text-caption text-muted-foreground">
                    {role}
                    <code>
                      {fontSize || '—'} /{' '}
                      {(lineHeight && scaledPixels(fontSize, Number(lineHeight))) ||
                        lineHeight ||
                        '—'}
                    </code>
                  </dt>
                  <dd
                    className={className}
                    style={{ fontSize: `var(${fontToken})`, lineHeight: `var(${leadingToken})` }}
                  >
                    {example}
                  </dd>
                </div>
              );
            })}
            <div className={typeRow}>
              <dt className="grid gap-0.5 text-caption text-muted-foreground">
                行内代码
                <code>{inlineCodeSize ? `${inlineCodeSize} · ${inlineCode}` : inlineCode}</code>
              </dt>
              <dd>
                <ConversationMarkdown text="运行 `pnpm test` 验证。" />
              </dd>
            </div>
          </dl>
        </CatalogPanel>
        <CatalogPanel title="间距和密度">
          <ul
            className="grid grid-cols-6 gap-2 border-y border-border py-2 text-caption"
            aria-label="建议间距，单位像素"
          >
            {spacingSteps.map((step) => (
              <li className="grid justify-items-start gap-1" key={step}>
                <span
                  aria-hidden="true"
                  className="h-1 rounded-xs bg-muted-foreground"
                  style={{ inlineSize: `calc(var(--baton-space-unit) * ${step})` }}
                />
                <code>{spacingLabel(step)} px</code>
              </li>
            ))}
          </ul>
          <dl className="grid gap-2 text-label @md:grid-cols-3">
            <div>
              <dt className="font-medium">
                {spacingLabel(1)}–{spacingLabel(2)} px
              </dt>
              <dd className="text-muted-foreground">图标与文字、状态标签内部</dd>
            </div>
            <div>
              <dt className="font-medium">
                {spacingLabel(3)}–{spacingLabel(4)} px
              </dt>
              <dd className="text-muted-foreground">列表行、表单项和卡片内边距</dd>
            </div>
            <div>
              <dt className="font-medium">
                {spacingLabel(6)}–{spacingLabel(8)} px
              </dt>
              <dd className="text-muted-foreground">主要内容区之间</dd>
            </div>
          </dl>
        </CatalogPanel>
        <TaskListSpecimen />
        <CatalogPanel title="圆角与层级">
          <dl className="grid gap-4 border-t border-border pt-3 @md:grid-cols-3">
            <div className="grid content-start gap-2">
              <dt className="font-medium">常规控件</dt>
              <dd className="text-label text-muted-foreground">6px 圆角和细边</dd>
              <dd>
                <Button size="xs" variant="outline">
                  快捷操作
                </Button>
              </dd>
            </div>
            <div className="grid content-start gap-2">
              <dt className="font-medium">大号控件</dt>
              <dd className="text-label text-muted-foreground">8px 圆角</dd>
              <dd>
                <Button size="lg">创建任务</Button>
              </dd>
            </div>
            <div className="grid content-start gap-2">
              <dt className="font-medium">内容容器</dt>
              <dd className="text-label text-muted-foreground">8px 圆角和细边</dd>
              <dd>
                <Card className="py-2">
                  <CardContent>运行记录</CardContent>
                </Card>
              </dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground">投影用于浮层和分段控件的当前项。</p>
        </CatalogPanel>
      </div>
    </CatalogPage>
  );
}
