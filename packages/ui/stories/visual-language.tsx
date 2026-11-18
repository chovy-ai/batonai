import { Badge, Button, Card, CardContent } from '@batonai/ui/components';
import { Check } from '@batonai/ui/icons';
import { useState } from 'react';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { usePreviewTokens } from './preview-tokens';

const taskStates = {
  complete: { name: '已完成', tone: 'success' },
  active: { name: '进行中', tone: 'outline' },
  queued: { name: '待处理', tone: 'secondary' },
  blocked: { name: '需要处理', tone: 'destructive' },
} as const;

const tasks = [
  { label: '核对主题与组件状态', owner: '界面检查', state: 'complete' },
  { label: '验证本地服务连接', owner: '桌面联调', state: 'active' },
  { label: '整理安装包验收记录', owner: '发布准备', state: 'queued' },
  { label: '定位启动超时原因', owner: '连接诊断', state: 'blocked' },
] as const;

function PalettePrinciples() {
  return (
    <CatalogPanel title="配色和边界" source="Color / Surface">
      <div className="catalog-panel-body grid gap-4">
        <div className="catalog-language-surfaces">
          <div className="bg-background">画布</div>
          <div className="bg-card">面板</div>
          <div className="bg-brand-muted text-brand-ink">选中</div>
        </div>
        <dl className="catalog-language-rules">
          <div>
            <dt>中性色做底</dt>
            <dd>页面用浅灰，面板用偏白；暗色版沿用同样的明度层级。</dd>
          </div>
          <div>
            <dt>主操作和品牌色各有用途</dt>
            <dd>
              主要按钮使用黑白反差。品牌色用于激活的筛选、链接和焦点，反馈用状态文字配合颜色。
            </dd>
          </div>
          <div>
            <dt>用细线分区</dt>
            <dd>先用间距和边框划分内容。浮层需要和下方内容区分时才加阴影。</dd>
          </div>
        </dl>
      </div>
    </CatalogPanel>
  );
}

function TaskListSpecimen() {
  const [unfinishedOnly, setUnfinishedOnly] = useState(false);
  const visible = unfinishedOnly ? tasks.filter(({ state }) => state !== 'complete') : tasks;

  return (
    <CatalogPanel title="任务列表样例" source="Composition">
      <div className="catalog-language-list">
        <div className="catalog-language-list-toolbar">
          <div className="grid gap-1">
            <h3 className="font-semibold">桌面端首轮验收</h3>
            <p role="status" className="text-xs text-muted-foreground">
              显示 {visible.length} / {tasks.length} 项
            </p>
          </div>
          <Button
            variant={unfinishedOnly ? 'selected' : 'outline'}
            size="sm"
            aria-pressed={unfinishedOnly}
            onClick={() => setUnfinishedOnly((current) => !current)}
          >
            仅看未完成
          </Button>
        </div>
        <ul aria-label="桌面端验收任务">
          {visible.map(({ label, owner, state }) => (
            <li className="catalog-language-list-row" key={label}>
              <span className="grid min-w-0 gap-0.5">
                <span className="font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">{owner}</span>
              </span>
              <Badge variant={taskStates[state].tone} className="shrink-0">
                {state === 'complete' && <Check aria-hidden="true" size={12} />}
                {taskStates[state].name}
              </Badge>
            </li>
          ))}
        </ul>
      </div>
    </CatalogPanel>
  );
}

const typeExamples = [
  {
    use: '页面标题',
    example: '任务',
    font: '--baton-type-display',
    leading: '--baton-leading-display',
    style: 'font-medium tracking-tight',
  },
  {
    use: '卡片、弹窗标题',
    example: '本地服务',
    font: '--baton-type-heading',
    leading: '--baton-leading-heading',
    style: 'font-medium',
  },
  {
    use: '分区标题',
    example: '运行记录',
    font: '--baton-type-title',
    leading: '--baton-leading-title',
    style: 'font-medium',
  },
  {
    use: '小标题',
    example: '关键交互',
    font: '--baton-type-section',
    leading: '--baton-leading-section',
    style: 'font-medium',
  },
  {
    use: '正文',
    example: '连接失败后可以重试。',
    font: '--baton-type-body',
    leading: '--baton-leading-body',
    style: '',
  },
  {
    use: '密集标签',
    example: '负责人',
    font: '--baton-type-label',
    leading: '--baton-leading-label',
    style: 'font-medium',
  },
  {
    use: '辅助信息',
    example: '10:42 · 本地工作区',
    font: '--baton-type-caption',
    leading: '--baton-leading-caption',
    style: 'text-muted-foreground',
  },
  {
    use: '微型信息',
    example: '3 个任务',
    font: '--baton-type-micro',
    leading: '--baton-leading-micro',
    style: 'text-muted-foreground',
  },
];

const specimenTokens = [
  ...typeExamples.flatMap(({ font, leading }) => [font, leading]),
  '--baton-space-unit',
];
const spacingSteps = [1, 2, 3, 4, 6];

export function VisualLanguagePreview() {
  const { values } = usePreviewTokens(specimenTokens);
  const spacing = Number.parseFloat(values['--baton-space-unit'] ?? '');
  const spacingLabel = (step: number) => (Number.isFinite(spacing) ? spacing * step : '—');

  return (
    <CatalogPage
      title="BatonAI 视觉语言"
      description="以会话和任务为中心。用清楚的文字层级和简洁的控件，突出当前内容与下一步操作。"
    >
      <div className="catalog-language-grid">
        <PalettePrinciples />
        <TaskListSpecimen />
      </div>
      <div className="catalog-panels">
        <CatalogPanel title="文字层级" source="字号 / 行高">
          <dl className="catalog-language-type">
            {typeExamples.map(({ use, font, leading, example, style }) => (
              <div key={use}>
                <dt>
                  <span>{use}</span>
                  <code>
                    {values[font]} / {values[leading]}
                  </code>
                </dt>
                <dd
                  className={style}
                  style={{ fontSize: `var(${font})`, lineHeight: `var(${leading})` }}
                >
                  {example}
                </dd>
              </div>
            ))}
          </dl>
        </CatalogPanel>
        <CatalogPanel title="间距和密度" source="Spacing">
          <div className="catalog-panel-body grid gap-4">
            <ul className="catalog-language-spacing" aria-label="建议间距，单位像素">
              {spacingSteps.map((step) => (
                <li key={step}>
                  <span
                    aria-hidden="true"
                    style={{ inlineSize: `calc(var(--baton-space-unit) * ${step})` }}
                  />
                  <code>{spacingLabel(step)}</code>
                </li>
              ))}
            </ul>
            <dl className="catalog-language-rules">
              <div>
                <dt>
                  {spacingLabel(1)}–{spacingLabel(2)} px
                </dt>
                <dd>图标、按钮文字和状态标签内部。</dd>
              </div>
              <div>
                <dt>
                  {spacingLabel(3)}–{spacingLabel(4)} px
                </dt>
                <dd>列表行、表单项和卡片内边距。</dd>
              </div>
              <div>
                <dt>{spacingLabel(6)} px</dt>
                <dd>分开主要内容区。对话正文保留舒适行高。</dd>
              </div>
            </dl>
          </div>
        </CatalogPanel>
      </div>
      <CatalogPanel title="圆角与层级" source="Control / Card">
        <div className="catalog-panel-body">
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="grid content-start gap-2">
              <dt className="font-semibold">紧凑控件</dt>
              <dd className="text-muted-foreground">小按钮和紧凑图标按钮使用较小圆角。</dd>
              <dd>
                <Button size="xs" variant="outline">
                  快捷操作
                </Button>
              </dd>
            </div>
            <div className="grid content-start gap-2">
              <dt className="font-semibold">常规控件</dt>
              <dd className="text-muted-foreground">常规按钮、输入框和大号按钮使用基础圆角。</dd>
              <dd>
                <Button>新建任务</Button>
              </dd>
            </div>
            <div className="grid content-start gap-2">
              <dt className="font-semibold">内容容器</dt>
              <dd className="text-muted-foreground">
                外层面板用较大的圆角，内层控件维持自己的尺寸。
              </dd>
              <dd>
                <Card>
                  <CardContent>
                    <Button size="sm" variant="outline">
                      面板操作
                    </Button>
                  </CardContent>
                </Card>
              </dd>
            </div>
          </dl>
        </div>
      </CatalogPanel>
    </CatalogPage>
  );
}
