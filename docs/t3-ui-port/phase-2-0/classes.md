# 二-0 D6：类名替换表（P0 全模块）

汇总 A1–A8、A10 十个模块由 `t3_facts.py classes` 提取并去重后的类名及统一替换规则。

## 1. 颜色（`color`）

除以下补充外，全部按 `docs/t3-ui-port/lookup.md` §2 规则替换（`white` → `on-solid`、`black` → `scrim`、`color-mix` → 语义 token/透明度）：

- 去重条目数：129
- 调色板状态色（`emerald-*`/`green-*` → `success`/`success-foreground`、`amber-*`/`yellow-*` → `warning`/`warning-foreground`、`red-*`/`rose-*` → `error`/`destructive`、`blue-*`/`sky-*` → `info`/`primary`、`zinc-*`/`neutral-*`/`slate-*` → `muted`/`muted-foreground`/`border`）全部映射至语义 token。

## 2. 圆角（`radius`）

- 去重条目数：8
- 全部按 `docs/t3-ui-port/lookup.md` §3 与 D1 新增的 `rounded-2xl` / `rounded-3xl` 及 `rounded-(--baton-radius-*)` 替换。

## 3. 任意值工具类（`arbitrary`，视图层 UI-ARBITRARY-01）

- 去重条目数：142
- 处理原则：固定尺寸优先使用标准 Tailwind 刻度或 `(--baton-*)` 语义 CSS 变量；组件级复杂样式（渐变遮罩、网格模板、自定义过渡）下沉至 `packages/ui` 纯展示组件。
