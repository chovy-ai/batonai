import { Badge, Button, Spinner } from '@batonai/ui/components';
import { ArrowRight, Check, PanelRightOpen, Plus } from '@batonai/ui/icons';
import { type CSSProperties, useId, useRef, useState } from 'react';
import {
  ButtonInspector,
  type ButtonPresets,
  type Geometry,
  getButtonSizeTokens,
  readButtonDefaults,
  type Size,
  sizes,
} from './button-inspector';

const variants = [
  { id: 'default', title: '主要操作', action: '新建任务', usage: '每组表单操作保留一个突出按钮。' },
  { id: 'outline', title: '次要操作', action: '取消', usage: '与主操作同组时用于取消或返回。' },
  { id: 'secondary', title: '柔和操作', action: '保存草稿', usage: '有明确动作但无需突出时使用。' },
  { id: 'ghost', title: '工具操作', action: '更多操作', usage: '用于工具栏或行尾的低优先级操作。' },
  {
    id: 'selected',
    title: '已激活',
    action: '仅看未完成',
    usage: '用于已开启的筛选或开关，同步设置 aria-pressed。',
  },
  {
    id: 'accent',
    title: '活动提示',
    action: '查看更新',
    usage: '提示有更新，保留低于已激活控件的强调。',
  },
  {
    id: 'destructive',
    title: '危险操作',
    action: '删除任务',
    usage: '标明删除等会造成损失的操作。',
  },
  {
    id: 'link',
    title: '内联操作',
    action: '查看说明',
    usage: '用于文中的轻量操作。页面跳转由链接承载。',
  },
] as const;

const iconSizes = { xs: 'icon-xs', sm: 'icon-sm', default: 'icon', lg: 'icon-lg' } as const;

function StateMatrix({ size, style }: { size: Size; style: CSSProperties }) {
  return (
    <div className="button-lab-table-wrap" style={style}>
      <table className="button-lab-table" aria-label="按钮状态预览">
        <thead>
          <tr>
            <th scope="col">变体</th>
            <th scope="col">默认</th>
            <th scope="col">禁用</th>
            <th scope="col">处理中</th>
          </tr>
        </thead>
        <tbody>
          {variants.map(({ id, title, action }) => (
            <tr key={id}>
              <th scope="row">
                <span>{title}</span>
                <code>{id}</code>
              </th>
              <td>
                <Button variant={id} size={size} aria-pressed={id === 'selected' || undefined}>
                  {action}
                </Button>
              </td>
              <td>
                <Button
                  variant={id}
                  size={size}
                  aria-pressed={id === 'selected' || undefined}
                  disabled
                >
                  {action}
                </Button>
              </td>
              <td>
                <Button
                  variant={id}
                  size={size}
                  aria-pressed={id === 'selected' || undefined}
                  disabled
                  aria-busy="true"
                >
                  <Spinner />
                  处理中
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SizeMatrix({ activeSize, presets }: { activeSize: Size; presets: ButtonPresets }) {
  return (
    <div className="button-lab-table-wrap">
      <table className="button-lab-table" aria-label="按钮尺寸与图标">
        <thead>
          <tr>
            <th scope="col">尺寸</th>
            <th scope="col">文字</th>
            <th scope="col">前置图标</th>
            <th scope="col">后置图标</th>
            <th scope="col">纯图标</th>
          </tr>
        </thead>
        <tbody>
          {sizes.map((size) => (
            <tr key={size} data-highlighted={activeSize === size}>
              <th scope="row">
                <span>{presets[size].label}</span>
                <code>{presets[size].height} px</code>
              </th>
              <td>
                <Button size={size}>新建任务</Button>
              </td>
              <td>
                <Button size={size}>
                  <Plus aria-hidden="true" />
                  添加任务
                </Button>
              </td>
              <td>
                <Button size={size}>
                  继续
                  <ArrowRight aria-hidden="true" />
                </Button>
              </td>
              <td>
                <Button size={iconSizes[size]} aria-label={`${presets[size].label} 尺寸添加任务`}>
                  <Plus aria-hidden="true" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UsageRules() {
  return (
    <details className="button-lab-frame button-lab-rules">
      <summary>使用规范与代码</summary>
      <div className="button-lab-sample">
        <dl>
          {variants.map(({ id, title, usage }) => (
            <div key={id} className="button-lab-rule">
              <dt>
                {title} <code>{id}</code>
              </dt>
              <dd>{usage}</dd>
            </div>
          ))}
        </dl>
        <p>
          提交期间组合 Spinner、disabled 和 aria-busy。纯图标按钮用 aria-label 命名。通过 Tab
          检查键盘焦点。
        </p>
        <div className="button-lab-context">
          <div className="button-lab-code">
            <h3>推荐</h3>
            <pre>
              <code>
                {'<Button disabled aria-busy="true">\n  <Spinner />\n  正在提交\n</Button>'}
              </code>
            </pre>
          </div>
          <div className="button-lab-code">
            <h3>避免</h3>
            <pre>
              <code>{'<Button>\n  <Spinner />\n  正在提交\n</Button>'}</code>
            </pre>
            <p>只有加载图标时，按钮仍可重复触发。</p>
          </div>
        </div>
      </div>
    </details>
  );
}

export function ButtonWorkbench() {
  const inspectorId = useId();
  const reopenButton = useRef<HTMLButtonElement>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [size, setSize] = useState<Size>('default');
  const [{ presets, geometry: defaultGeometry }] = useState(readButtonDefaults);
  const [metrics, setMetrics] = useState(defaultGeometry);
  const [submitted, setSubmitted] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  const preset = presets[size];
  const sizeTokens = getButtonSizeTokens(size);
  const previewStyle: CSSProperties & Partial<Record<`--baton-${string}`, string>> = {
    [sizeTokens.height]: metrics.height === preset.height ? undefined : `${metrics.height}px`,
    [sizeTokens.padding]: metrics.padding === preset.padding ? undefined : `${metrics.padding}px`,
    [sizeTokens.gap]: metrics.gap === preset.gap ? undefined : `${metrics.gap}px`,
    '--baton-radius-base':
      metrics.radius === defaultGeometry.radius ? undefined : `${metrics.radius}px`,
  };

  return (
    <div className="button-lab" data-inspector={inspectorOpen ? 'open' : 'closed'}>
      <main className="button-lab-canvas">
        <header className="button-lab-heading">
          <p>
            基础组件 <span aria-hidden="true">/</span> Button
          </p>
          <div className="button-lab-heading-line">
            <h1>按钮</h1>
            {!inspectorOpen && (
              <Button
                ref={reopenButton}
                size="sm"
                variant="outline"
                onClick={() => {
                  setInspectorOpen(true);
                  requestAnimationFrame(() =>
                    document.getElementById(`${inspectorId}-tab-design`)?.focus(),
                  );
                }}
              >
                <PanelRightOpen aria-hidden="true" />
                展开检查器
              </Button>
            )}
          </div>
          <p>比较不同状态和尺寸。检查器中的调整会实时应用到状态预览。</p>
        </header>

        <section className="button-lab-frame" aria-label="按钮状态">
          <header className="button-lab-frame-header">
            <h2>
              <span className="button-lab-dot" aria-hidden="true" />
              状态预览
            </h2>
            <span className="button-lab-preview-theme">
              <span>亮色</span>
              <span>暗色</span>
            </span>
          </header>
          <StateMatrix size={size} style={previewStyle} />
        </section>

        <section className="button-lab-group" aria-labelledby="button-sizes-heading">
          <h2 id="button-sizes-heading">尺寸与图标</h2>
          <div className="button-lab-frame">
            <SizeMatrix activeSize={size} presets={presets} />
          </div>
        </section>

        <section className="button-lab-group" aria-labelledby="button-context-heading">
          <h2 id="button-context-heading">使用示例</h2>
          <div className="button-lab-context">
            <div className="button-lab-frame button-lab-sample">
              <h3>提交与反馈</h3>
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  setSubmitted(true);
                }}
                onReset={() => setSubmitted(false)}
              >
                <Button type="submit" disabled={submitted}>
                  提交任务
                </Button>
                <Button variant="outline" type="reset">
                  {submitted ? '重新填写' : '取消'}
                </Button>
                {submitted && (
                  <Badge variant="success" role="status">
                    已提交
                  </Badge>
                )}
              </form>
            </div>
            <div className="button-lab-frame button-lab-sample">
              <h3>筛选状态</h3>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant={filterActive ? 'selected' : 'outline'}
                  aria-pressed={filterActive}
                  onClick={() => setFilterActive((active) => !active)}
                >
                  <Check className={filterActive ? undefined : 'invisible'} aria-hidden="true" />
                  仅看未完成
                </Button>
              </div>
            </div>
            <div className="button-lab-frame button-lab-sample">
              <h3>紧凑工具栏</h3>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="icon-xs" variant="ghost" aria-label="添加快捷操作">
                  <Plus aria-hidden="true" />
                </Button>
                <Button size="xs" variant="outline">
                  批量操作
                </Button>
              </div>
            </div>
          </div>
        </section>
        <UsageRules />
      </main>

      {inspectorOpen && (
        <ButtonInspector
          id={inspectorId}
          size={size}
          metrics={metrics}
          presets={presets}
          defaultGeometry={defaultGeometry}
          onSize={(preset) => {
            const { height, padding, gap } = presets[preset];
            setSize(preset);
            setMetrics(({ radius }) => ({ height, padding, gap, radius }));
          }}
          onMetrics={(key: keyof Geometry, value: number) =>
            setMetrics((values) => ({ ...values, [key]: value }))
          }
          onReset={() => {
            setSize('default');
            setMetrics(defaultGeometry);
          }}
          onClose={() => {
            setInspectorOpen(false);
            requestAnimationFrame(() => reopenButton.current?.focus());
          }}
        />
      )}
    </div>
  );
}
