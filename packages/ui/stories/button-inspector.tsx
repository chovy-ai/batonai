import { Button, Input } from '@batonai/ui/components';
import { Download, LayoutGrid, PanelRightClose, RotateCcw } from '@batonai/ui/icons';
import { type KeyboardEvent, useId, useState } from 'react';
import { usePreviewTokens } from './preview-tokens';

const presetFallbacks = {
  xs: { label: 'XS', height: 24, padding: 8, gap: 4 },
  sm: { label: 'S', height: 28, padding: 10, gap: 4 },
  default: { label: 'M', height: 32, padding: 10, gap: 6 },
  lg: { label: 'L', height: 36, padding: 14, gap: 6 },
} as const;

export type Size = keyof typeof presetFallbacks;
export const sizes: Size[] = ['xs', 'sm', 'default', 'lg'];
type Preset = { label: string; height: number; padding: number; gap: number };
export type ButtonPresets = Record<Size, Preset>;

const metricsInfo = [
  { key: 'height', label: '按钮高度', property: 'height', min: 22, max: 44 },
  { key: 'padding', label: '水平内边距', property: 'padding-inline', min: 5, max: 20 },
  { key: 'gap', label: '图标间距', property: 'gap', min: 2, max: 12 },
  { key: 'radius', label: '基础圆角', property: '--baton-radius-base', min: 0, max: 16 },
] as const;

export type Geometry = Record<(typeof metricsInfo)[number]['key'], number>;

export function getButtonSizeTokens(size: Size) {
  const padding = size === 'xs' ? 'compact' : size === 'lg' ? 'wide' : 'standard';
  return {
    height: `--baton-control-height-${size === 'default' ? 'md' : size}`,
    padding: `--baton-control-padding-${padding}`,
    gap:
      size === 'xs' || size === 'sm'
        ? '--baton-control-icon-gap-compact'
        : '--baton-control-icon-gap',
  } as const;
}

export function readButtonDefaults(): { presets: ButtonPresets; geometry: Geometry } {
  const style =
    typeof document === 'undefined' ? undefined : getComputedStyle(document.documentElement);
  const px = (token: string, fallback: number) => {
    const raw = style?.getPropertyValue(token).trim();
    const value = raw?.endsWith('px') ? Number(raw.slice(0, -2)) : NaN;
    return Number.isFinite(value) ? value : fallback;
  };
  const read = (size: Size): Preset => {
    const fallback = presetFallbacks[size];
    const tokens = getButtonSizeTokens(size);
    return {
      label: fallback.label,
      height: px(tokens.height, fallback.height),
      padding: px(tokens.padding, fallback.padding),
      gap: px(tokens.gap, fallback.gap),
    };
  };
  const presets = { xs: read('xs'), sm: read('sm'), default: read('default'), lg: read('lg') };
  const { height, padding, gap } = presets.default;
  return { presets, geometry: { height, padding, gap, radius: px('--baton-radius-base', 8) } };
}

const colors = [
  ['品牌强调', '--baton-accent'],
  ['主按钮底色', '--baton-action-fill'],
  ['主按钮文字', '--baton-action-text'],
  ['危险强调', '--baton-danger'],
  ['危险操作文字', '--baton-danger-text'],
  ['危险操作底色', '--baton-danger-fill'],
] as const;

const typography = [
  ['辅助文字', '--baton-type-caption'],
  ['按钮文字', '--baton-type-label'],
  ['正文', '--baton-type-body'],
  ['正文行高', '--baton-leading-body'],
  ['标题', '--baton-type-heading'],
] as const;

const inspectorTokens = [...colors, ...typography].map(([, token]) => token);

function MetricField({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const accepted =
    draft === undefined ||
    (draft.trim() !== '' &&
      Number.isInteger(Number(draft)) &&
      Number(draft) >= min &&
      Number(draft) <= max);

  return (
    <div className="button-lab-metric">
      <label htmlFor={id}>{label}</label>
      <div className="button-lab-number">
        <Input
          id={id}
          type="number"
          min={min}
          max={max}
          step={1}
          value={draft ?? value}
          aria-invalid={!accepted || undefined}
          onBlur={() => setDraft(undefined)}
          onChange={(event) => {
            const input = event.currentTarget;
            setDraft(input.value);
            if (input.value && input.validity.valid) {
              onChange(input.valueAsNumber);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === 'Escape') {
              event.currentTarget.blur();
            }
          }}
        />
        <span aria-hidden="true">px</span>
      </div>
    </div>
  );
}

function ThemeColors({ theme, values }: { theme: string; values: Record<string, string> }) {
  return (
    <section className="button-lab-inspector-section" aria-label="主题颜色">
      <div className="button-lab-inspector-title">
        <h3>主题颜色</h3>
        <span>{theme === 'dark' ? '暗色' : '亮色'}</span>
      </div>
      <dl className="button-lab-colors">
        {colors.map(([label, token]) => (
          <div key={token}>
            <dt>{label}</dt>
            <dd title={token}>
              <span
                className="button-lab-color-swatch"
                aria-hidden="true"
                style={{ background: `var(${token})` }}
              />
              <code>{values[token]?.toUpperCase() || token}</code>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const tabs = [
  { id: 'design', label: '设计' },
  { id: 'changes', label: '变更' },
] as const;
type InspectorTab = (typeof tabs)[number]['id'];

export function ButtonInspector({
  id,
  size,
  metrics,
  presets,
  defaultGeometry,
  onSize,
  onMetrics,
  onReset,
  onClose,
}: {
  id: string;
  size: Size;
  metrics: Geometry;
  presets: ButtonPresets;
  defaultGeometry: Geometry;
  onSize: (size: Size) => void;
  onMetrics: (key: keyof Geometry, value: number) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<InspectorTab>('design');
  const { theme, values } = usePreviewTokens(inspectorTokens);
  const diffs = metricsInfo.filter(({ key }) => metrics[key] !== defaultGeometry[key]);
  const customSize = size !== 'default';
  const changed = customSize || diffs.length > 0;
  const css = `.baton-button {\n${metricsInfo.map(({ key, property }) => `  ${property}: ${metrics[key]}px;`).join('\n')}\n}\n`;

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    let next: InspectorTab;
    switch (event.key) {
      case 'Home':
        next = 'design';
        break;
      case 'End':
        next = 'changes';
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        next = tab === 'design' ? 'changes' : 'design';
        break;
      default:
        return;
    }
    event.preventDefault();
    setTab(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <aside id={id} className="button-lab-inspector" aria-label="样式检查器">
      <header className="button-lab-inspector-header">
        <div className="button-lab-inspector-tabs" role="tablist" aria-label="检查器视图">
          {tabs.map(({ id: name, label }) => (
            <Button
              key={name}
              id={`${id}-tab-${name}`}
              variant="ghost"
              size="sm"
              role="tab"
              aria-selected={tab === name}
              aria-controls={`${id}-panel-${name}`}
              tabIndex={tab === name ? 0 : -1}
              onClick={() => setTab(name)}
              onKeyDown={onTabKey}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="button-lab-inspector-actions">
          <Button
            variant="ghost"
            size="icon"
            aria-label="恢复默认"
            title="恢复默认"
            disabled={!changed}
            onClick={onReset}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="收起检查器"
            title="收起检查器"
            onClick={onClose}
          >
            <PanelRightClose aria-hidden="true" />
          </Button>
        </div>
      </header>

      <div className="button-lab-inspector-subject">
        <LayoutGrid aria-hidden="true" size={16} />
        <h2>按钮样式</h2>
      </div>
      <div
        id={`${id}-panel-design`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-design`}
        hidden={tab !== 'design'}
      >
        <section className="button-lab-inspector-section" aria-label="尺寸与间距">
          <div className="button-lab-inspector-title">
            <h3>尺寸</h3>
            <span>组件</span>
          </div>
          <fieldset className="button-lab-segments">
            <legend className="sr-only">预设尺寸</legend>
            {sizes.map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant="ghost"
                aria-pressed={preset === size}
                onClick={() => onSize(preset)}
              >
                {presets[preset].label}
              </Button>
            ))}
          </fieldset>
          <div className="button-lab-metric-grid">
            {metricsInfo
              .filter(({ key }) => key !== 'radius')
              .map(({ key, label, min, max }) => (
                <MetricField
                  key={key}
                  label={label}
                  min={min}
                  max={max}
                  value={metrics[key]}
                  onChange={(value) => onMetrics(key, value)}
                />
              ))}
          </div>
        </section>
        <section className="button-lab-inspector-section" aria-label="外观">
          <div className="button-lab-inspector-title">
            <h3>外观</h3>
            <span>当前预览</span>
          </div>
          <div className="button-lab-metric-grid">
            <MetricField
              label="基础圆角"
              min={0}
              max={16}
              value={metrics.radius}
              onChange={(value) => onMetrics('radius', value)}
            />
            <span
              className="button-lab-radius-demo"
              style={{ borderRadius: metrics.radius }}
              aria-hidden="true"
            />
          </div>
        </section>
        <ThemeColors theme={theme} values={values} />
        <section className="button-lab-inspector-section" aria-label="字体">
          <div className="button-lab-inspector-title">
            <h3>字体</h3>
            <span>参考规格</span>
          </div>
          <dl className="button-lab-type-grid">
            {typography.map(([label, token]) => (
              <div key={token}>
                <dt>{label}</dt>
                <dd title={token}>{values[token] || token}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <div
        id={`${id}-panel-changes`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-changes`}
        hidden={tab !== 'changes'}
      >
        <section className="button-lab-inspector-section" aria-label="样式变更">
          {changed ? (
            <dl className="button-lab-diffs">
              {customSize && (
                <div>
                  <dt>预设尺寸</dt>
                  <dd>
                    M <span aria-hidden="true">→</span> {presets[size].label}
                  </dd>
                </div>
              )}
              {diffs.map(({ key, label }) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    {defaultGeometry[key]} <span aria-hidden="true">→</span> {metrics[key]} px
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-muted-foreground">当前预览没有变更。</p>
          )}
        </section>
      </div>

      <footer className="button-lab-inspector-footer">
        <Button asChild variant="outline">
          <a
            href={`data:text/css;charset=UTF-8,${encodeURIComponent(css)}`}
            download="batonai-button.css"
          >
            <Download aria-hidden="true" />
            导出 CSS
          </a>
        </Button>
      </footer>
    </aside>
  );
}
