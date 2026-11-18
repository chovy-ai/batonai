import type { Meta, StoryObj } from '@storybook/react-vite';
import themeSource from '../src/tokens.css?raw';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { usePreviewTokens } from './preview-tokens';
import { VisualLanguagePreview } from './visual-language';

const meta = { title: 'Foundations/Theme', tags: ['catalog'] } satisfies Meta;
export default meta;

const swatches = [
  ['页面背景', '--baton-surface-canvas', '--baton-text-default'],
  ['卡片', '--baton-surface-panel', '--baton-text-panel'],
  ['主要操作', '--baton-action-fill', '--baton-action-text'],
  ['选中提示', '--baton-selection-fill', '--baton-accent-ink'],
  ['次要操作', '--baton-secondary-fill', '--baton-secondary-text'],
  ['弱强调', '--baton-surface-muted', '--baton-text-muted'],
  ['成功反馈', '--baton-success-fill', '--baton-success-text'],
  ['错误提示', '--baton-danger-fill', '--baton-danger-text'],
  ['危险强调', '--baton-danger', '--baton-danger-on-solid'],
] as const;

const sourceTokens = [
  ...new Set(
    [...themeSource.matchAll(/^\s*--baton-[a-z0-9-]+\s*:/gm)].map(([declaration]) =>
      declaration.slice(0, -1).trim(),
    ),
  ),
];

const groups = [
  {
    id: 'colors',
    label: '颜色',
    prefixes: [
      'surface',
      'text',
      'action',
      'accent',
      'selection',
      'secondary',
      'border',
      'focus',
      'success',
      'danger',
    ],
  },
  { id: 'typography', label: '字体与行高', prefixes: ['font', 'type', 'leading'] },
  { id: 'controls', label: '控件尺寸与间距', prefixes: ['control', 'space'] },
  { id: 'shape', label: '圆角与阴影', prefixes: ['radius', 'shadow'] },
  { id: 'layout', label: '页面布局', prefixes: ['page', 'reading', 'row'] },
  { id: 'motion', label: '动效', prefixes: ['duration', 'ease'] },
] as const;

const categorized = groups.map((group) => ({
  ...group,
  tokens: sourceTokens.filter((name) =>
    group.prefixes.some(
      (prefix) => name === `--baton-${prefix}` || name.startsWith(`--baton-${prefix}-`),
    ),
  ),
}));
const assigned = new Set(categorized.flatMap(({ tokens }) => tokens));
const inventory = [
  ...categorized,
  { id: 'others', label: '其他', tokens: sourceTokens.filter((name) => !assigned.has(name)) },
].filter(({ tokens }) => tokens.length);

function ColorSamples() {
  return (
    <details className="catalog-token-samples">
      <summary>配色组合预览</summary>
      <ul className="catalog-swatch-grid">
        {swatches.map(([label, surface, foreground]) => (
          <li key={surface} className="catalog-swatch">
            <div
              className="catalog-swatch-sample"
              aria-hidden="true"
              style={{ backgroundColor: `var(${surface})`, color: `var(${foreground})` }}
            >
              Aa
            </div>
            <div className="catalog-swatch-label">
              <strong>{label}</strong>
              <code>
                {surface} / {foreground}
              </code>
            </div>
          </li>
        ))}
      </ul>
      <div className="catalog-panels">
        <CatalogPanel title="圆角" source="--baton-radius-xs … --baton-radius-full">
          <div className="catalog-panel-body">
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3">
              {radiusTiers.map(({ name, className, use }) => (
                <li key={name} className="grid gap-1.5">
                  <div className={`h-12 border border-border bg-muted ${className}`} />
                  <code className="text-caption">{name}</code>
                  <span className="text-caption text-muted-foreground">{use}</span>
                </li>
              ))}
            </ul>
          </div>
        </CatalogPanel>
        <CatalogPanel title="阴影" source="--baton-shadow-panel / menu / floating">
          <div className="catalog-panel-body">
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
              {shadowTiers.map(({ name, className, use }) => (
                <li
                  key={name}
                  className={`grid gap-1 border border-border bg-card p-4 ${className}`}
                >
                  <code className="text-caption">{name}</code>
                  <span className="text-caption text-muted-foreground">{use}</span>
                </li>
              ))}
            </ul>
          </div>
        </CatalogPanel>
        <CatalogPanel title="焦点" source="--baton-focus-ring">
          <div className="catalog-panel-body">
            <div className="rounded-md border border-border p-4 text-sm outline-2 outline-offset-1 outline-ring">
              聚焦时的描边
            </div>
          </div>
        </CatalogPanel>
      </div>
    </details>
  );
}

const radiusTiers = [
  { name: 'none', className: 'rounded-none', use: '列表行、表格、侧栏' },
  { name: 'xs · 3px', className: 'rounded-xs', use: '行内代码、复选框' },
  { name: 'sm · 4px', className: 'rounded-sm', use: '微型元素' },
  { name: 'md · 6px', className: 'rounded-md', use: '小按钮、菜单项' },
  { name: 'lg · 8px', className: 'rounded-lg', use: '输入框、Popover' },
  { name: 'xl · 12px', className: 'rounded-xl', use: '卡片、菜单、弹窗' },
  { name: 'full', className: 'rounded-full', use: '头像、状态点、开关' },
];

const shadowTiers = [
  { name: 'shadow-card', className: 'rounded-xl shadow-card', use: '卡片、内容页面' },
  { name: 'shadow-menu', className: 'rounded-xl shadow-menu', use: '菜单、Popover、Tooltip' },
  {
    name: 'shadow-floating',
    className: 'rounded-xl shadow-floating',
    use: '弹窗、抽屉、浮动操作条',
  },
];

function TokenInventory() {
  const { theme, values } = usePreviewTokens(sourceTokens);
  const themeLabel = theme === 'dark' ? '暗色' : '亮色';

  return (
    <CatalogPage
      title="主题变量"
      description={`共 ${sourceTokens.length} 个 BatonAI token。列表读取当前主题的值，可在顶部切换亮色和暗色。`}
    >
      <nav className="catalog-token-index" aria-label="Token 分类">
        {inventory.map(({ id, label, tokens }) => (
          <a key={id} href={`#tokens-${id}`}>
            {label} <span>{tokens.length}</span>
          </a>
        ))}
      </nav>
      {inventory.map(({ id, label, tokens }) => (
        <div key={id} id={`tokens-${id}`} className="catalog-token-section">
          <CatalogPanel title={label} source={`${tokens.length} 个 · ${themeLabel}`}>
            <table className="catalog-token-table" aria-label={`${label} Token 清单`}>
              <thead>
                <tr>
                  <th scope="col">变量名</th>
                  <th scope="col">当前值</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((name) => (
                  <tr key={name}>
                    <th scope="row">
                      <code>{name}</code>
                    </th>
                    <td>
                      <div className="catalog-token-value">
                        {id === 'colors' && (
                          <span aria-hidden="true" style={{ backgroundColor: `var(${name})` }} />
                        )}
                        <code>{values[name] || '—'}</code>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CatalogPanel>
        </div>
      ))}
      <ColorSamples />
    </CatalogPage>
  );
}

export const Tokens: StoryObj<typeof meta> = { render: () => <TokenInventory /> };

export const VisualLanguage: StoryObj<typeof meta> = {
  name: '视觉语言',
  render: () => <VisualLanguagePreview />,
};
