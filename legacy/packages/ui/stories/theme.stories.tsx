import { Badge, Input, Link, SearchInput } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId, useState } from 'react';
import themeSource from '../src/tokens.css?raw';
import { CatalogPage, CatalogPanel } from './catalog-layout';
import { usePreviewTokens } from './preview-tokens';
import { VisualLanguagePreview } from './visual-language';

const meta = { title: 'Foundations/Theme', tags: ['catalog'] } satisfies Meta;
export default meta;

const colorGroups = [
  {
    label: '界面表面与交互',
    columns: 'grid-cols-3 @sm:grid-cols-6',
    swatches: [
      ['画布', '--baton-surface-canvas', '--baton-text-default'],
      ['侧栏', '--baton-surface-sidebar', '--baton-text-default'],
      ['面板', '--baton-surface-panel', '--baton-text-panel'],
      ['浮层', '--baton-surface-elevated', '--baton-text-panel'],
      ['输入面', '--baton-surface-input', '--baton-text-default'],
      ['撰写面', '--baton-surface-composer', '--baton-text-default'],
      ['消息面', '--baton-surface-message', '--baton-text-default'],
      ['主要操作', '--baton-action-fill', '--baton-action-text'],
      ['控件强调', '--baton-accent-fill', '--baton-accent-text'],
      ['选中', '--baton-selection-fill', '--baton-text-panel'],
      ['次要操作', '--baton-secondary-fill', '--baton-secondary-text'],
      ['辅助信息', '--baton-surface-muted', '--baton-text-muted'],
    ],
  },
  {
    label: '状态颜色',
    columns: 'grid-cols-4',
    swatches: [
      ['信息', '--baton-info-fill', '--baton-info-text'],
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
      'accent',
      'link',
      'selection',
      'secondary',
      'border',
      'focus',
      'modal',
      'command-scrim',
      'info',
      'success',
      'warning',
      'danger',
    ],
  },
  {
    id: 'typography',
    label: '字体与行高',
    prefixes: ['font', 'type', 'leading', 'code-editor', 'message-paragraph-gap'],
  },
  { id: 'controls', label: '控件尺寸与间距', prefixes: ['control', 'space', 'scrollbar'] },
  { id: 'shape', label: '圆角与阴影', prefixes: ['radius', 'shadow'] },
  {
    id: 'layout',
    label: '页面布局',
    prefixes: ['page', 'reading', 'row', 'conversation', 'sidebar', 'rail'],
  },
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
  { name: 'xs · 2px', className: 'rounded-xs', use: '行内代码、复选框' },
  { name: 'sm · 4px', className: 'rounded-sm', use: '微型元素' },
  { name: 'md · 6px', className: 'rounded-md', use: '按钮、表单、菜单项、导航与标签页' },
  { name: 'lg · 8px', className: 'rounded-lg', use: '大号控件、卡片、设置分区' },
  { name: 'xl · 10px', className: 'rounded-xl', use: '消息、菜单、Popover' },
  { name: '2xl · 14px', className: 'rounded-(--baton-radius-2xl)', use: '弹窗、命令面板' },
  { name: 'composer · 20px', className: 'rounded-(--baton-radius-composer)', use: '对话撰写区' },
  {
    name: 'full',
    className: 'rounded-(--baton-radius-full)',
    use: '圆形头像、状态点、开关、对话发送',
  },
];

const shadowTiers = [
  {
    name: '平面',
    className: 'rounded-lg bg-card',
    use: '表单、卡片、对话撰写区',
  },
  {
    name: 'shadow-control',
    className: 'rounded-md bg-popover shadow-control',
    use: '分段控件的当前项',
  },
  {
    name: 'shadow-menu',
    className: 'rounded-xl bg-popover shadow-menu',
    use: '菜单、Popover、Tooltip',
  },
  {
    name: 'shadow-floating',
    className: 'rounded-(--baton-radius-2xl) bg-popover shadow-floating',
    use: '弹窗、抽屉、批量操作条',
  },
  {
    name: 'shadow-command',
    className: 'rounded-(--baton-radius-2xl) bg-popover shadow-command',
    use: '全局命令面板',
  },
];

function ColorSamples() {
  return (
    <section className="grid gap-4" aria-label="颜色角色">
      {colorGroups.map(({ label, columns, swatches }) => (
        <CatalogPanel key={label} title={label}>
          <ul
            className={`grid gap-px overflow-hidden rounded-lg border border-border bg-border ${columns}`}
          >
            {swatches.map(([name, surface, foreground]) => (
              <li key={surface} className="grid bg-card text-card-foreground">
                <div
                  className="grid h-8 place-items-center text-section font-medium"
                  aria-hidden="true"
                  style={{ backgroundColor: `var(${surface})`, color: `var(${foreground})` }}
                >
                  Aa
                </div>
                <span className="border-t border-divider px-1 py-1 text-center text-caption">
                  {name}
                </span>
              </li>
            ))}
          </ul>
        </CatalogPanel>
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
    <div
      id="theme-shape-examples"
      tabIndex={-1}
      className="grid scroll-mt-[calc(var(--baton-page-header-height)+0.75rem)] gap-6"
    >
      <CatalogPanel title="圆角">
        <ul className="grid grid-cols-3 gap-x-3 gap-y-4 border-y border-divider py-3 @sm:grid-cols-5">
          {radiusTiers.map(({ name, className, use }) => (
            <li key={name} className="grid content-start gap-1">
              <div
                aria-hidden="true"
                className={`mb-1 h-12 w-16 border border-border bg-muted ${className}`}
              />
              <code className="text-caption">{name}</code>
              <span className="text-caption text-muted-foreground">{use}</span>
            </li>
          ))}
        </ul>
      </CatalogPanel>
      <CatalogPanel title="阴影">
        <ul className="grid grid-cols-2 gap-4 border-y border-divider py-3 @sm:grid-cols-4">
          {shadowTiers.map(({ name, className, use }) => (
            <li key={name} className="grid content-start gap-1">
              <div
                aria-hidden="true"
                className={`mb-1 h-8 w-14 border border-border ${className}`}
              />
              <code className="text-caption">{name}</code>
              <span className="text-caption text-muted-foreground">{use}</span>
            </li>
          ))}
        </ul>
      </CatalogPanel>
      <CatalogPanel title="键盘焦点">
        <label htmlFor={focusExampleId} className="grid max-w-xs gap-1.5 text-label">
          任务名称
          <Input id={focusExampleId} defaultValue="核对界面布局" />
        </label>
      </CatalogPanel>
    </div>
  );
}

const indexLinkClass =
  'inline-flex min-h-6 items-center gap-1.5 rounded-md px-1.5 text-label hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

function TokenTable({
  id,
  label,
  tokens,
  values,
  themeLabel,
}: {
  id: string;
  label: string;
  tokens: readonly string[];
  values: Record<string, string>;
  themeLabel: string;
}) {
  return (
    <div
      id={`tokens-${id}`}
      tabIndex={-1}
      className="min-w-0 scroll-mt-[calc(var(--baton-page-header-height)+0.75rem)]"
    >
      <CatalogPanel title={label}>
        <table
          className="w-full table-fixed text-caption [&_:where(th,td)]:px-2 [&_:where(th,td)]:py-2 [&_:where(th,td)]:text-start [&_:where(th,td)]:align-top"
          aria-label={`${label}变量`}
        >
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="w-[56%] font-medium">
                变量名
              </th>
              <th scope="col" className="font-medium">
                当前值（{themeLabel}）
              </th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((name) => (
              <tr key={name} className="border-t border-divider">
                <th scope="row" className="font-normal wrap-anywhere">
                  <code>{name}</code>
                </th>
                <td className="wrap-anywhere text-muted-foreground">
                  <div className="flex items-start gap-2">
                    {(id === 'colors' || name === '--baton-scrollbar-thumb') && (
                      <span
                        aria-hidden="true"
                        className="mt-px size-3.5 shrink-0 rounded-sm border border-border"
                        style={{ backgroundColor: `var(${name})` }}
                      />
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
  );
}

function TokenInventory() {
  const { theme, values } = usePreviewTokens(sourceTokens);
  const themeLabel = theme === 'dark' ? '暗色' : '亮色';
  const searchId = useId();
  const [query, setQuery] = useState('');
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
      <div className="mx-auto grid w-full max-w-(--baton-reading-width) min-w-0 gap-6">
        <ColorSamples />
        <div className="grid gap-2">
          <div className="grid w-full max-w-xs gap-1">
            <label htmlFor={searchId} className="text-label font-medium">
              搜索变量
            </label>
            <SearchInput
              id={searchId}
              placeholder="例如 warning 或 shadow…"
              value={query}
              onValueChange={setQuery}
              shortcut
            />
          </div>
          {filteredInventory.length > 0 && (
            <nav
              className="flex flex-wrap items-center gap-1 border-b border-divider pb-2"
              aria-label="变量分类"
            >
              {/* Storybook sets the preview's default link target to the parent window. */}
              {filteredInventory.map(({ id, label, tokens }) => (
                <Link
                  key={id}
                  href={`#tokens-${id}`}
                  target="_self"
                  variant="unstyled"
                  className={indexLinkClass}
                >
                  {label}
                  <span className="text-caption text-muted-foreground tabular-nums">
                    {tokens.length}
                  </span>
                </Link>
              ))}
              {!term && (
                <Link
                  href="#theme-shape-examples"
                  target="_self"
                  variant="unstyled"
                  className={indexLinkClass}
                >
                  圆角、阴影与焦点示例
                </Link>
              )}
            </nav>
          )}
        </div>
        {filteredInventory.length === 0 ? (
          <p role="status" className="text-label text-muted-foreground">
            没有匹配的主题变量
          </p>
        ) : (
          filteredInventory.map((group) => (
            <TokenTable key={group.id} {...group} values={values} themeLabel={themeLabel} />
          ))
        )}
        {!term && <ShapeSamples />}
      </div>
    </CatalogPage>
  );
}

export const Tokens: StoryObj<typeof meta> = { render: () => <TokenInventory /> };

export const VisualLanguage: StoryObj<typeof meta> = {
  name: '文字与间距',
  render: () => <VisualLanguagePreview />,
};
