import { usePersistCallback } from '@batonai/ui';
import { Badge, Input, Link } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ChangeEvent, useId, useState } from 'react';
import themeSource from '../src/tokens.css?raw';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { usePreviewTokens } from './preview-tokens';
import { VisualLanguagePreview } from './visual-language';

const meta = { title: 'Foundations/Theme', tags: ['catalog'] } satisfies Meta;
export default meta;

const colorGroups = [
  {
    label: '界面表面与交互',
    swatches: [
      ['画布', '--baton-surface-canvas', '--baton-text-default'],
      ['面板', '--baton-surface-panel', '--baton-text-panel'],
      ['浮层', '--baton-surface-elevated', '--baton-text-panel'],
      ['主要操作', '--baton-action-fill', '--baton-action-text'],
      ['选中', '--baton-selection-fill', '--baton-text-panel'],
      ['次要操作', '--baton-secondary-fill', '--baton-secondary-text'],
      ['辅助信息', '--baton-surface-muted', '--baton-text-muted'],
    ],
  },
  {
    label: '状态颜色',
    swatches: [
      ['成功', '--baton-success-fill', '--baton-success-text'],
      ['警告', '--baton-warning-fill', '--baton-warning-text'],
      ['错误', '--baton-danger-fill', '--baton-danger-text'],
    ],
  },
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
      'link',
      'selection',
      'secondary',
      'border',
      'focus',
      'success',
      'warning',
      'danger',
    ],
  },
  { id: 'typography', label: '字体与行高', prefixes: ['font', 'type', 'leading'] },
  { id: 'controls', label: '控件尺寸与间距', prefixes: ['control', 'space', 'scrollbar'] },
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

const radiusTiers = [
  { name: 'none', className: 'rounded-none', use: '列表行、表格、侧栏' },
  { name: 'xs · 3px', className: 'rounded-xs', use: '行内代码、复选框' },
  { name: 'sm · 4px', className: 'rounded-sm', use: '微型元素' },
  { name: 'md · 6px', className: 'rounded-md', use: '小按钮、菜单项、小号方形头像' },
  { name: 'lg · 8px', className: 'rounded-lg', use: '输入框、Popover、方形头像' },
  { name: 'xl · 12px', className: 'rounded-xl', use: '卡片、菜单、弹窗' },
  { name: 'full', className: 'rounded-full', use: '圆形头像、状态点、开关' },
];

const shadowTiers = [
  { name: 'shadow-card', className: 'rounded-xl bg-card shadow-card', use: '卡片、内容页面' },
  {
    name: 'shadow-menu',
    className: 'rounded-xl bg-popover shadow-menu',
    use: '菜单、Popover、Tooltip',
  },
  {
    name: 'shadow-floating',
    className: 'rounded-xl bg-popover shadow-floating',
    use: '弹窗、抽屉、批量操作条',
  },
];

function ColorSamples() {
  return (
    <section className="grid gap-4" aria-label="颜色角色">
      {colorGroups.map(({ label, swatches }) => (
        <section key={label} className="grid gap-2" aria-label={label}>
          <h2 className="text-title font-medium">{label}</h2>
          <ul className="catalog-swatch-grid">
            {swatches.map(([name, surface, foreground]) => (
              <li key={surface} className="catalog-swatch">
                <div
                  className="catalog-swatch-sample"
                  aria-hidden="true"
                  style={{ backgroundColor: `var(${surface})`, color: `var(${foreground})` }}
                >
                  Aa
                </div>
                <strong className="catalog-swatch-label font-medium">{name}</strong>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <ul className="flex flex-wrap gap-2" aria-label="实际组件中的状态颜色">
        <li>
          <Badge variant="success">已完成</Badge>
        </li>
        <li>
          <Badge variant="warning">等待处理</Badge>
        </li>
        <li>
          <Badge variant="destructive">失败</Badge>
        </li>
      </ul>
    </section>
  );
}

function ShapeSamples() {
  const focusExampleId = useId();
  return (
    <div className="catalog-panels">
      <CatalogPanel title="圆角">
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
      <CatalogPanel title="阴影">
        <div className="catalog-panel-body">
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
            {shadowTiers.map(({ name, className, use }) => (
              <li key={name} className={`grid gap-1 border border-border p-4 ${className}`}>
                <code className="text-caption">{name}</code>
                <span className="text-caption text-muted-foreground">{use}</span>
              </li>
            ))}
          </ul>
        </div>
      </CatalogPanel>
      <CatalogPanel title="键盘焦点">
        <div className="catalog-panel-body">
          <label htmlFor={focusExampleId} className="grid gap-1.5 text-label">
            任务名称
            <Input id={focusExampleId} defaultValue="核对界面布局" />
          </label>
        </div>
      </CatalogPanel>
    </div>
  );
}

function TokenInventory() {
  const { theme, values } = usePreviewTokens(sourceTokens);
  const themeLabel = theme === 'dark' ? '暗色' : '亮色';
  const searchId = useId();
  const [query, setQuery] = useState('');
  const updateQuery = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
  });
  const term = query.trim().toLowerCase();
  const filteredInventory = inventory
    .map((group) => ({
      ...group,
      tokens: term
        ? group.tokens.filter(
            (name) =>
              name.toLowerCase().includes(term) ||
              (values[name]?.toLowerCase().includes(term) ?? false),
          )
        : group.tokens,
    }))
    .filter(({ tokens }) => tokens.length > 0);

  return (
    <CatalogPage title="主题变量">
      <ColorSamples />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label htmlFor={searchId} className="grid w-full max-w-xs gap-1 text-label font-medium">
          搜索变量
          <Input
            id={searchId}
            type="search"
            placeholder="例如 warning 或 shadow…"
            value={query}
            onChange={updateQuery}
          />
        </label>
        <nav className="catalog-token-index" aria-label="Token 分类">
          {filteredInventory.map(({ id, label, tokens }) => (
            <Link key={id} href={`#tokens-${id}`} variant="unstyled">
              {label} <span>{tokens.length}</span>
            </Link>
          ))}
          {!term && (
            <Link href="#theme-shape-examples" variant="unstyled">
              圆角、阴影与焦点示例
            </Link>
          )}
        </nav>
      </div>
      {filteredInventory.length === 0 ? (
        <p role="status" className="text-label text-muted-foreground">
          没有匹配的主题变量
        </p>
      ) : (
        filteredInventory.map(({ id, label, tokens }) => (
          <div key={id} id={`tokens-${id}`} className="catalog-token-section">
            <CatalogPanel title={label}>
              <table className="catalog-token-table" aria-label={`${label} Token 清单`}>
                <thead>
                  <tr>
                    <th scope="col">变量名</th>
                    <th scope="col">当前值（{themeLabel}）</th>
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
                          {(id === 'colors' || name === '--baton-scrollbar-thumb') && (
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
        ))
      )}
      {!term && (
        <div id="theme-shape-examples" className="catalog-token-section">
          <ShapeSamples />
        </div>
      )}
    </CatalogPage>
  );
}

export const Tokens: StoryObj<typeof meta> = { render: () => <TokenInventory /> };

export const VisualLanguage: StoryObj<typeof meta> = {
  name: '文字与间距',
  render: () => <VisualLanguagePreview />,
};
