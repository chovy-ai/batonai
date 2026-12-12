import { CheckCircle2, CircleAlert, Info, LoaderCircle, TriangleAlert } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties } from 'react';

const meta = {
  title: 'Foundation/DesignTokens',
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const SURFACE_TOKENS = [
  { name: 'background', token: '--baton-background', bgClass: 'bg-background' },
  { name: 'card', token: '--baton-card', bgClass: 'bg-card' },
  { name: 'popover', token: '--baton-popover', bgClass: 'bg-popover' },
  { name: 'surface-raised', token: '--baton-surface-raised', bgClass: 'bg-surface-raised' },
  { name: 'secondary', token: '--baton-secondary', bgClass: 'bg-secondary' },
  { name: 'muted', token: '--baton-muted', bgClass: 'bg-muted' },
  { name: 'accent', token: '--baton-accent', bgClass: 'bg-accent' },
  { name: 'message', token: '--baton-message-surface', bgClass: 'bg-message' },
  { name: 'code', token: '--baton-code-background', bgClass: 'bg-code' },
  { name: 'sidebar', token: '--baton-sidebar', bgClass: 'bg-sidebar' },
  {
    name: 'sidebar-control',
    token: '--baton-sidebar-control-surface',
    bgClass: 'bg-sidebar-control-surface',
  },
  {
    name: 'sidebar-row-selected',
    token: '--baton-sidebar-row-selected',
    bgClass: 'bg-sidebar-row-selected',
  },
] as const;

const TEXT_TOKENS = [
  { name: 'foreground', token: '--baton-foreground', textClass: 'text-foreground' },
  {
    name: 'secondary-foreground',
    token: '--baton-secondary-foreground',
    textClass: 'text-secondary-foreground',
  },
  {
    name: 'muted-foreground',
    token: '--baton-muted-foreground',
    textClass: 'text-muted-foreground',
  },
  { name: 'placeholder', token: '--baton-placeholder', textClass: 'text-placeholder' },
  {
    name: 'secondary-label',
    token: '--baton-secondary-label',
    textClass: 'text-secondary-label',
  },
  { name: 'icon-muted', token: '--baton-icon-muted', textClass: 'text-icon-muted' },
] as const;

const SEMANTIC_SURFACES = [
  {
    label: '信息提示',
    token: 'info / info-surface / info-foreground',
    surfaceClass: 'bg-info-surface border-info/30 text-info-foreground',
    dotClass: 'bg-info',
    icon: Info,
  },
  {
    label: '成功状态',
    token: 'success / success-surface / success-foreground',
    surfaceClass: 'bg-success-surface border-success/30 text-success-foreground',
    dotClass: 'bg-success',
    icon: CheckCircle2,
  },
  {
    label: '警告提示',
    token: 'warning / warning-surface / warning-foreground',
    surfaceClass: 'bg-warning-surface border-warning/30 text-warning-foreground',
    dotClass: 'bg-warning',
    icon: TriangleAlert,
  },
  {
    label: '错误状态',
    token: 'error / error-surface / error-foreground',
    surfaceClass: 'bg-error-surface border-error/30 text-error-foreground',
    dotClass: 'bg-error',
    icon: CircleAlert,
  },
] as const;

const TYPOGRAPHY_SCALE = [
  { label: 'text-xl', meta: '20px', className: 'text-xl font-semibold tracking-tight' },
  { label: 'text-lg', meta: '18px', className: 'text-lg font-semibold' },
  { label: 'text-base', meta: '16px', className: 'text-base font-medium' },
  { label: 'text-sm', meta: '14px', className: 'text-sm' },
  { label: 'text-xs', meta: '12px', className: 'text-xs' },
  { label: 'text-2xs', meta: '11px', className: 'text-2xs' },
  { label: 'text-3xs', meta: '10px', className: 'text-3xs' },
  { label: 'text-4xs', meta: '8px', className: 'text-4xs' },
  { label: 'text-5xs', meta: '7px', className: 'text-5xs' },
] as const;

const RADIUS_SCALE = [
  { label: 'xs', size: '2px', className: 'rounded-xs' },
  { label: 'sm', size: '4px', className: 'rounded-sm' },
  { label: 'md', size: '6px', className: 'rounded-md' },
  { label: 'lg', size: '8px', className: 'rounded-lg' },
  { label: 'xl', size: '12px', className: 'rounded-xl' },
  { label: '2xl', size: '16px', className: 'rounded-2xl' },
  { label: '3xl', size: '20px', className: 'rounded-3xl' },
  { label: 'full', size: '9999px', className: 'rounded-full' },
] as const;

const RUNNING_ANIMATION_STYLE = {
  '--visible-animation-state': 'running',
} as CSSProperties;

const SCROLL_LINES = Array.from({ length: 14 }, (_, index) => ({
  id: `scroll-row-${index + 1}`,
  title: `会话记录 #${index + 1}`,
  detail: `packages/ui/src/tokens.css:${(index + 1) * 12}`,
}));

export const PaletteAndSurfaces: Story = {
  render: () => (
    <main className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              主题 Token 与语义色板
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              覆盖亮色 / 暗色表面层级、文字层级、语义状态、Diff 色板、边框与侧边栏作用域 Token。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
              Primary Solid
            </span>
            <span className="inline-flex items-center rounded-md bg-destructive px-2.5 py-1 text-xs font-medium text-on-solid">
              Destructive Solid
            </span>
            <span className="inline-flex items-center rounded-md border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
              Secondary
            </span>
          </div>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            表面层级 Surface Tokens
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {SURFACE_TOKENS.map((item) => (
              <div
                key={item.name}
                className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
              >
                <div className={`${item.bgClass} h-12 border-b border-border`} />
                <div className="flex flex-col gap-0.5 px-3 py-2">
                  <span className="text-xs font-medium text-foreground">{item.name}</span>
                  <code className="text-2xs text-muted-foreground">{item.token}</code>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              文字层级 Text Hierarchy
            </h2>
            <div className="flex flex-col gap-2">
              {TEXT_TOKENS.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2"
                >
                  <span className={`${item.textClass} text-sm font-medium`}>
                    {item.name} 示例文本
                  </span>
                  <code className="text-2xs text-muted-foreground">{item.token}</code>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              语义状态与 Diff 色板 Semantic &amp; Diff
            </h2>
            <div className="flex flex-col gap-2">
              {SEMANTIC_SURFACES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className={`${item.surfaceClass} flex items-center justify-between rounded-lg border px-3 py-2`}
                  >
                    <span className="flex items-center gap-2 text-xs font-medium">
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                      {item.label}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className={`${item.dotClass} size-2.5 rounded-full`}
                        aria-hidden="true"
                      />
                      <code className="text-2xs">{item.token}</code>
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <div className="rounded-md border border-border bg-code px-2.5 py-2">
                <span className="block font-mono text-xs font-medium text-diff-addition-foreground">
                  +42 新增行
                </span>
                <code className="text-3xs text-muted-foreground">diff-addition</code>
              </div>
              <div className="rounded-md border border-border bg-code px-2.5 py-2">
                <span className="block font-mono text-xs font-medium text-diff-deletion-foreground">
                  -18 删除行
                </span>
                <code className="text-3xs text-muted-foreground">diff-deletion</code>
              </div>
              <div className="rounded-md border border-border bg-code px-2.5 py-2">
                <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <span className="size-2.5 rounded-full bg-pr-merged" aria-hidden="true" />
                  已合并 PR
                </span>
                <code className="text-3xs text-muted-foreground">pr-merged</code>
              </div>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              边框与焦点环 Borders &amp; Focus Ring
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-background p-3">
                <span className="block text-xs font-medium text-foreground">border-border</span>
                <span className="text-2xs text-muted-foreground">默认分隔线与卡片边框</span>
              </div>
              <div className="rounded-lg border border-input bg-background p-3">
                <span className="block text-xs font-medium text-foreground">border-input</span>
                <span className="text-2xs text-muted-foreground">输入控件与表单描边</span>
              </div>
              <div className="rounded-lg border border-ring bg-background p-3 ring-2 ring-ring/40">
                <span className="block text-xs font-medium text-foreground">ring-ring</span>
                <span className="text-2xs text-muted-foreground">键盘焦点可见环</span>
              </div>
              <div className="rounded-lg bg-message p-3 text-message-foreground">
                <span className="block text-xs font-medium">bg-message</span>
                <span className="text-2xs text-muted-foreground">用户消息气泡表面</span>
              </div>
            </div>
          </section>

          <section
            data-app-sidebar=""
            className="flex flex-col gap-2 rounded-xl border border-sidebar-border bg-sidebar p-4 text-sidebar-foreground"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wide text-sidebar-muted-foreground uppercase">
                侧边栏作用域 [data-app-sidebar]
              </h2>
              <code className="text-3xs text-sidebar-muted-foreground">sidebar tokens</code>
            </div>
            <div className="rounded-md bg-sidebar-control-surface px-3 py-1.5 text-xs text-sidebar-muted-foreground">
              搜索会话与项目…
            </div>
            <div className="flex flex-col gap-1">
              <div className="rounded-md px-3 py-1.5 text-xs text-sidebar-foreground">
                默认会话行（sidebar）
              </div>
              <div className="rounded-md bg-sidebar-row-hover px-3 py-1.5 text-xs text-sidebar-foreground">
                悬停状态行（sidebar-row-hover）
              </div>
              <div className="rounded-md bg-sidebar-row-selected px-3 py-1.5 text-xs font-medium text-sidebar-foreground">
                选中状态行（sidebar-row-selected）
              </div>
              <div className="rounded-md bg-sidebar-row-active px-3 py-1.5 text-xs font-medium text-sidebar-foreground">
                激活状态行（sidebar-row-active）
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  ),
};

export const PaletteAndSurfacesDark: Story = {
  globals: { theme: 'dark' },
  render: PaletteAndSurfaces.render,
};

export const GlassScrollbarsTypographyMotion: Story = {
  render: () => (
    <main className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="border-b border-border pb-4">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            玻璃表面、滚动条、排版、圆角与动效工具类
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            验证 surface-glass、dialog-glass、dropdown-glass、alert-glass、6px 滚动条、topbar
            渐隐遮罩、字体阶梯与骨架动效。
          </p>
        </header>

        <section className="flex flex-col gap-3">
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            玻璃表面与遮罩 Glass &amp; Backdrop Utilities
          </h2>
          <div className="relative overflow-hidden rounded-2xl border border-border bg-secondary p-5">
            <div
              className="pointer-events-none absolute inset-0 grid grid-cols-6 gap-2 opacity-60"
              aria-hidden="true"
            >
              <div className="bg-primary/20" />
              <div className="bg-info/20" />
              <div className="bg-success/20" />
              <div className="bg-warning/20" />
              <div className="bg-destructive/20" />
              <div className="bg-pr-merged/20" />
            </div>

            <div className="relative grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="surface-glass rounded-xl border border-border p-4">
                <span className="block text-xs font-semibold text-foreground">surface-glass</span>
                <p className="mt-1 text-2xs text-muted-foreground">
                  通用悬浮玻璃表面，支持亮暗模式 blur 与 saturation 调节。
                </p>
              </div>

              <div className="dialog-glass rounded-xl border p-4">
                <span className="block text-xs font-semibold text-foreground">dialog-glass</span>
                <p className="mt-1 text-2xs text-muted-foreground">
                  弹窗玻璃容器，含深投影与暗色顶部 1px 内高光。
                </p>
              </div>

              <div className="dropdown-glass rounded-xl p-4 text-popover-foreground">
                <span className="block text-xs font-semibold">dropdown-glass</span>
                <p className="mt-1 text-2xs text-muted-foreground">
                  菜单与弹层玻璃容器，基于 popover 表面混合高不透明度。
                </p>
              </div>
            </div>

            <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div
                data-variant="info"
                className="alert-glass rounded-lg border border-info/30 px-3 py-2.5"
              >
                <span className="block text-xs font-medium text-info-foreground">
                  alert-glass (info)
                </span>
                <span className="text-2xs text-muted-foreground">4% 信息玻璃着色</span>
              </div>
              <div
                data-variant="success"
                className="alert-glass rounded-lg border border-success/30 px-3 py-2.5"
              >
                <span className="block text-xs font-medium text-success-foreground">
                  alert-glass (success)
                </span>
                <span className="text-2xs text-muted-foreground">4% 成功玻璃着色</span>
              </div>
              <div
                data-variant="warning"
                className="alert-glass rounded-lg border border-warning/30 px-3 py-2.5"
              >
                <span className="block text-xs font-medium text-warning-foreground">
                  alert-glass (warning)
                </span>
                <span className="text-2xs text-muted-foreground">4% 警告玻璃着色</span>
              </div>
              <div
                data-variant="error"
                className="alert-glass rounded-lg border border-error/30 px-3 py-2.5"
              >
                <span className="block text-xs font-medium text-error-foreground">
                  alert-glass (error)
                </span>
                <span className="text-2xs text-muted-foreground">4% 错误玻璃着色</span>
              </div>
            </div>

            <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="dialog-backdrop rounded-xl border border-border px-4 py-3">
                <span className="block text-xs font-semibold text-foreground">dialog-backdrop</span>
                <span className="text-2xs text-muted-foreground">
                  弹窗背景遮罩（60% 亮色 / 64% 暗色 + 4px 模糊）
                </span>
              </div>
              <div className="surface-grain rounded-xl border border-border bg-card px-4 py-3">
                <span className="block text-xs font-semibold text-foreground">surface-grain</span>
                <span className="text-2xs text-muted-foreground">
                  256px 颗粒噪声纹理，用于浮层与全局画布质感对齐
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                6px 滚动条与顶部渐隐遮罩 Scrollbar &amp; Fade
              </h2>
              <code className="text-3xs text-muted-foreground">
                scrollbar-gutter-both + topbar-scroll-fade
              </code>
            </div>
            <div className="overflow-hidden rounded-lg border border-border bg-background">
              <div className="topbar-scroll-fade scrollbar-gutter-both h-52 overflow-y-scroll p-2">
                <div className="flex flex-col gap-1.5 pt-1">
                  {SCROLL_LINES.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      className="flex w-full items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="text-xs font-medium text-foreground">{row.title}</span>
                      <code className="text-2xs text-muted-foreground">{row.detail}</code>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              排版阶梯 Typography Scale
            </h2>
            <div className="flex flex-col gap-1.5">
              {TYPOGRAPHY_SCALE.map((item) => (
                <div
                  key={item.label}
                  className="flex items-baseline justify-between gap-4 border-b border-border/60 pb-1 last:border-b-0"
                >
                  <span className={`${item.className} text-foreground`}>
                    BatonAI 协作工作台 0123456789
                  </span>
                  <code className="shrink-0 text-3xs text-muted-foreground">
                    {item.label} ({item.meta})
                  </code>
                </div>
              ))}
              <div className="mt-1 rounded-md border border-border bg-code px-3 py-2">
                <pre className="m-0 text-xs text-foreground">
                  <code>const ratio = &quot;font-mono default on pre &amp; code&quot;;</code>
                </pre>
              </div>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              圆角阶梯 Radius Scale
            </h2>
            <div className="grid grid-cols-4 gap-3">
              {RADIUS_SCALE.map((item) => (
                <div key={item.label} className="flex flex-col items-center gap-1.5">
                  <div
                    className={`${item.className} flex h-12 w-full items-center justify-center border border-primary/50 bg-primary/10 text-xs font-medium text-foreground`}
                  >
                    {item.label}
                  </div>
                  <code className="text-3xs text-muted-foreground">{item.size}</code>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              骨架屏与状态动效 Motion &amp; Indicators
            </h2>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3">
                <span className="text-2xs font-medium text-muted-foreground">animate-skeleton</span>
                <div className="animate-skeleton flex flex-col gap-2">
                  <div className="h-3 w-3/4 rounded-sm bg-accent" />
                  <div className="h-3 w-1/2 rounded-sm bg-accent" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
                  <span
                    className="animate-status-pulse size-2.5 rounded-full bg-success"
                    aria-hidden="true"
                  />
                  <span className="text-2xs text-foreground">status-pulse</span>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
                  <span className="relative flex size-2.5 items-center justify-center">
                    <span
                      className="animate-status-ping absolute inline-flex size-full rounded-full bg-info"
                      aria-hidden="true"
                    />
                    <span className="relative size-2 rounded-full bg-info" aria-hidden="true" />
                  </span>
                  <span className="text-2xs text-foreground">status-ping</span>
                </div>
                <div
                  className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2"
                  style={RUNNING_ANIMATION_STYLE}
                >
                  <LoaderCircle
                    className="visible-animate-spin size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  <span className="text-2xs text-foreground">visible-spin</span>
                </div>
              </div>

              <div
                className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2"
                style={RUNNING_ANIMATION_STYLE}
              >
                <span className="live-tool-shine text-xs font-medium" aria-hidden="true">
                  正在执行工具调用 live-tool-shine…
                </span>
                <code className="text-3xs text-muted-foreground">live-tool-shine</code>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  ),
};
