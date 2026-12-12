# 对照表

改写控件时查这里。查不到的值不要自己造，按 [`task-card-rules.md` §4](task-card-rules.md#4-什么时候停下来问) 停下来问。

这些表覆盖 C1 的 50 个控件文件。其它模块的同类表由二-0 的 D6 产出，规则相同。

## 1. import

| T3 的写法                                                                                                                         | 换成                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `import { cn } from "~/lib/utils"`                                                                                                | `import { cn } from '../../lib/cn'`                                                                                  |
| `import { XIcon } from "lucide-react"`                                                                                            | `import { X } from '../../icons'`，见 [§4](#4-图标)                                                                  |
| `import { useGT } from "gt-react"`、`msg`、`T`                                                                                    | `uiMessages` 加 `useTranslator`，见 [§5](#5-文案)                                                                    |
| `import { m } from "~/i18n/messages"`                                                                                             | 同上；不在组件里时用 `uiMessages.t('<键>')`                                                                          |
| `import { useFormattingLocale } from "~/i18n/I18nProvider"`                                                                       | `import { useLocale } from '../../i18n/use-i18n'`                                                                    |
| `import { Button } from "~/components/ui/button"`                                                                                 | `import { Button } from '../button/button'`（相对路径，指到部件文件）                                                |
| `import { PortalContainerContext } from "./portal-container"`                                                                     | `import { PortalContainerContext } from '../overlay-support/portal-container-context'`                               |
| `import * as React from "react"` 后用 `React.useState`                                                                            | 具名 import：`import { useState } from 'react'`                                                                      |
| `import { observeVisibleAnimation } from "~/lib/visibleAnimation"`                                                                | `import { observeVisibleAnimation } from '../../lib/visible-animation'`                                              |
| `import { observeResize } from "~/lib/observeResize"`                                                                             | `import { observeResize } from '../../lib/observe-resize'`                                                           |
| `import { … } from "~/lib/safePolygon"`                                                                                           | `import { … } from '../../lib/safe-polygon'`                                                                         |
| `import { useNativeTitlebarHeight } from "~/lib/windowControlsOverlay"`                                                           | `import { useNativeTitlebarHeight } from '../../lib/window-controls-overlay'`                                        |
| `import { announceSidebarVisibility } from "~/lib/accessibilityAnnouncements"`                                                    | `import { announceSidebarVisibility } from '../../lib/accessibility-announcements'`                                  |
| `import { useMediaQuery } from "~/hooks/useMediaQuery"`                                                                           | `import { useMediaQuery } from '../../hooks/use-media-query'`                                                        |
| `import { useResizeDrag } from "~/hooks/useResizeDrag"`                                                                           | `import { useResizeDrag } from '../../hooks/use-resize-drag'`                                                        |
| `import { AnimatedHeight } from "../AnimatedHeight"`                                                                              | `import { AnimatedHeight } from '../animated-height/animated-height'`                                                |
| `import { T3Wordmark } from "../T3Wordmark"`                                                                                      | `import { BatonMark } from '../../icons'`，见 [`phase-2-1.md`](phase-2-1.md#需要特别处理的控件) 的 `standalone-page` |
| `~/hooks/useLocalStorage`、`~/hooks/useSettings`、`effect/Schema`                                                                 | 不搬。见 `phase-2-1.md` 的 `sidebar`                                                                                 |
| `~/composerDraftStore`、`~/hooks/useThreadRouteTarget`、`~/threadPopoutStore`、`~/hooks/useCopyToClipboard`、`@t3tools/contracts` | 不搬。见 `phase-2-1.md` 的 `toast`                                                                                   |

`packages/ui` 内部互相引用一律用相对路径指到具体文件，不经过 `components.ts`，也不写 `@batonai/ui/…`。

## 2. 颜色

UI-COLOR-01 不允许的写法，按下表替换。表里的 `<p>` 是工具类前缀（`bg`、`text`、`border`、`ring`、`shadow`、`fill`、`stroke` 等），`N` 是透明度。前面的变体前缀（`dark:`、`hover:`、`data-[…]:`）原样保留。

| T3 的写法                                                                                                                      | 换成                     | 说明                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| `<p>-white`                                                                                                                    | `<p>-on-solid`           | `on-solid` 是实色底上的文字和高光，亮暗主题下都是白                                                      |
| `<p>-white/N`                                                                                                                  | `<p>-on-solid/N`         |                                                                                                          |
| `<p>-black`                                                                                                                    | `<p>-scrim`              | `scrim` 是压暗层和投影的颜色，亮暗主题下都是黑                                                           |
| `<p>-black/N`                                                                                                                  | `<p>-scrim/N`            |                                                                                                          |
| `<p>-[color-mix(in_srgb,var(--contrast-X)_N%,transparent)]`                                                                    | `<p>-X/N`                | 例：`border-[color-mix(in_srgb,var(--contrast-foreground)_18%,transparent)]` 换成 `border-foreground/18` |
| `<p>-[color-mix(in_srgb,var(--X)_N%,transparent)]`，`X` 是 [`data/tokens.tsv`](data/tokens.tsv) 里有 `tailwind_color` 的 token | `<p>-<tailwind_color>/N` |                                                                                                          |
| `--theme(--color-black/4%)` 这类写在任意值里的调色板引用                                                                       | 不改                     | 不触发 UI-COLOR-01，照搬                                                                                 |
| `[Highlight]`、`[CanvasText]`、`[HighlightText]`（`forced-colors:` 下的系统色）                                                | 不改                     | 不触发 UI-COLOR-01，照搬                                                                                 |

C1 里出现的全部取值见 [`data/c1-classes.tsv`](data/c1-classes.tsv) 里 `rule` 为 `color` 的 24 行。上表套不上的只有 `badge.tsx` 的 `label` 变体，四个类换成两个：

| T3 的写法（`badge.tsx`）                                                                                                                          | 换成                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `bg-[color-mix(in_srgb,var(--label)_8%,transparent)]` 和 `dark:bg-[color-mix(in_srgb,var(--label)_12%,transparent)]`                              | `bg-(--baton-badge-label-fill)`   |
| `text-[color-mix(in_srgb,var(--label)_30%,var(--color-foreground))]` 和 `dark:text-[color-mix(in_srgb,var(--label)_45%,var(--color-foreground))]` | `text-(--baton-badge-label-text)` |

这两个变量依赖调用处设置的 `--label`，所以定义在元素上而不是 `:root` 上。F2 会把下面这段写进 `tokens.css`：

```css
[data-slot="badge"] {
  --baton-badge-label-fill: color-mix(in srgb, var(--label) 8%, transparent);
  --baton-badge-label-text: color-mix(in srgb, var(--label) 30%, var(--baton-foreground));

  @variant dark {
    --baton-badge-label-fill: color-mix(in srgb, var(--label) 12%, transparent);
    --baton-badge-label-text: color-mix(in srgb, var(--label) 45%, var(--baton-foreground));
  }
}
```

## 3. 圆角

UI-RADIUS-01 只允许 `rounded-{none,xs,sm,md,lg,xl,full}` 和 `rounded-(--baton-radius-*)`，可以带方向（`rounded-t-lg`、`rounded-s-(--baton-radius-lg-inner)`）。规范修订 D1 确认后再加上 `2xl`、`3xl`。

方向前缀（`-t`、`-b`、`-s`、`-e` 等）和变体前缀原样保留，只换后半段。

| T3 的写法                                                             | 换成                                     | 取值      |
| --------------------------------------------------------------------- | ---------------------------------------- | --------- |
| `rounded`                                                             | `rounded-sm`                             | 4px       |
| `rounded-[.25rem]`                                                    | `rounded-sm`                             | 4px       |
| `rounded-[3px]`、`rounded-[calc(var(--radius)-5px)]`                  | `rounded-(--baton-radius-2xs)`           | 3px       |
| `rounded-2xl`、`rounded-b-2xl`                                        | 不改（依赖 D1 的圆角条目已确认）         | 16px      |
| `rounded-[calc(var(--radius-sm)-1px)]`                                | `rounded-(--baton-radius-sm-inner)`      | 3px       |
| `rounded-[calc(var(--radius-md)-1px)]`                                | `rounded-(--baton-radius-md-inner)`      | 5px       |
| `rounded-[calc(var(--radius-lg)-1px)]`                                | `rounded-(--baton-radius-lg-inner)`      | 7px       |
| `rounded-[calc(var(--radius-xl)-1px)]`                                | `rounded-(--baton-radius-xl-inner)`      | 11px      |
| `rounded-[calc(var(--radius-2xl)-1px)]`                               | `rounded-(--baton-radius-2xl-inner)`     | 15px      |
| `rounded-[var(--control-radius)]`                                     | `rounded-(--baton-radius-control)`       | 8px       |
| `rounded-[calc(var(--control-radius)-1px)]`                           | `rounded-(--baton-radius-control-inner)` | 7px       |
| `rounded-[inherit]`                                                   | `rounded-(--baton-radius-inherit)`       | `inherit` |
| `rounded-(--thumb-size)`                                              | `rounded-full`                           | 见下      |
| `rounded-[var(--thumb-size)/calc(var(--thumb-size)*1.1)]`、`…*1.10)]` | 整个类连同它的变体前缀一起删掉           | 见下      |

最后两行是 `switch.tsx` 和 `menu.tsx` 里开关滑块的圆角。T3 在按下时把滑块压成椭圆，这个值没有允许的写法。默认决定 N4：滑块一直是正圆，按下时的横向拉伸（`scale-x-110`）保留。这是已知的视觉差异，记在控件卡的完成报告里。

带 `-inner` 的 token 是「外层圆角减去 1px 边线」，用在有边线的容器里的内层元素上。

## 4. 图标

规则：Lucide 的导出名去掉结尾的 `Icon`，从 `../../icons` 引入。JSX 里的标签名同样去掉 `Icon`。

```tsx
// T3
import { ChevronDownIcon, XIcon } from 'lucide-react';
<ChevronDownIcon className="size-4" />;

// BatonAI
import { ChevronDown, X } from '../../icons';
<ChevronDown className="size-4" />;
```

- 有的文件写的是不带 `Icon` 的名字（`X`、`Plus`、`ChevronDown`），不用改名，只改 import 的来源。
- 局部变量和 Lucide 导出同名时（例如组件里已经有一个叫 `Check` 的东西），import 时改名：`import { Check as CheckGlyph } from '../../icons'`。
- 类型 `LucideProps` 从 `../../icons` 引入，名字不变。
- P0 用到的 154 个图标全部列在 [`data/icons.tsv`](data/icons.tsv)，F5 一次性导出。C1 用到其中 19 个：

  `Check`、`ChevronDown`、`ChevronLeft`、`ChevronRight`、`ChevronUp`、`ChevronsUpDown`、`CircleAlert`、`CircleCheck`、`Copy`、`Info`、`LoaderCircle`、`Minus`、`PanelLeft`、`PanelLeftClose`、`Plus`、`RefreshCw`、`Search`、`TriangleAlert`、`X`

## 5. 文案

规则：

1. 文案放在 `packages/ui/src/i18n/ui-messages.ts`，`zh-CN` 和 `en-US` 两套，键名用下表的。
2. 组件里：`const t = useTranslator(uiMessages);`，然后 `t('<键>')`。两个 import 是 `import { uiMessages } from '../../i18n/ui-messages';` 和 `import { useTranslator } from '../../i18n/use-i18n';`。
3. 不在组件里（模块级函数）：`uiMessages.t('<键>')`。
4. 带变量：`t('wizardStep', { step, number: index + 1 })`。
5. T3 的 `context` 参数是给译者看的说明，不搬。

| T3 的英文                                                 | 所在文件                            | 键                        | zh-CN                              | en-US                                                      |
| --------------------------------------------------------- | ----------------------------------- | ------------------------- | ---------------------------------- | ---------------------------------------------------------- |
| Close                                                     | `dialog.tsx`、`sheet.tsx`           | `close`                   | 关闭                               | Close                                                      |
| Loading                                                   | `spinner.tsx`                       | `loading`                 | 加载中…                            | Loading…                                                   |
| Failed to copy                                            | `anchoredCopyToast.ts`              | `copyFailed`              | 复制失败                           | Failed to copy                                             |
| Sidebar                                                   | `sidebar.tsx`                       | `sidebar`                 | 侧栏                               | Sidebar                                                    |
| Displays the mobile sidebar.                              | `sidebar.tsx`                       | `sidebarSheetDescription` | 以抽屉显示侧栏。                   | Shows the sidebar as a drawer.                             |
| Toggle Sidebar                                            | `sidebar.tsx`                       | `sidebarToggle`           | 切换侧栏                           | Toggle sidebar                                             |
| Show sidebar                                              | `sidebar.tsx`                       | `sidebarShow`             | 显示侧栏                           | Show sidebar                                               |
| Resize Sidebar                                            | `sidebar.tsx`                       | `sidebarResize`           | 调整侧栏宽度                       | Resize sidebar                                             |
| Drag to resize sidebar                                    | `sidebar.tsx`                       | `sidebarResizeHint`       | 拖动以调整侧栏宽度                 | Drag to resize the sidebar                                 |
| Sidebar shown                                             | `lib/accessibilityAnnouncements.ts` | `sidebarShown`            | 侧栏已显示                         | Sidebar shown                                              |
| Sidebar hidden                                            | `lib/accessibilityAnnouncements.ts` | `sidebarHidden`           | 侧栏已隐藏                         | Sidebar hidden                                             |
| Notifications                                             | `toast.tsx`                         | `toastRegion`             | 通知                               | Notifications                                              |
| Dismiss notification                                      | `toast.tsx`                         | `toastDismiss`            | 关闭通知                           | Dismiss notification                                       |
| Show details                                              | `toast.tsx`                         | `showDetails`             | 显示详情                           | Show details                                               |
| Hide details                                              | `toast.tsx`                         | `hideDetails`             | 隐藏详情                           | Hide details                                               |
| Copy error                                                | `toast.tsx`                         | `toastCopyError`          | 复制错误信息                       | Copy error                                                 |
| Copied error                                              | `toast.tsx`                         | `toastErrorCopied`        | 已复制错误信息                     | Error copied                                               |
| Clipboard API is unavailable while copying error-message. | `toast.tsx`                         | `toastCopyUnavailable`    | 无法访问剪贴板，错误信息没有复制。 | The clipboard is unavailable, so the error was not copied. |
| Failed to copy error-message to the clipboard.            | `toast.tsx`                         | `toastCopyErrorFailed`    | 错误信息没有复制到剪贴板。         | The error could not be copied to the clipboard.            |
| Setup progress                                            | `wizard.tsx`                        | `wizardProgress`          | 设置进度                           | Setup progress                                             |
| {step}, step {number}                                     | `wizard.tsx`                        | `wizardStep`              | {step}，第 {number} 步             | {step}, step {number}                                      |
| {step}, step {number}, {summary}                          | `wizard.tsx`                        | `wizardStepSummary`       | {step}，第 {number} 步，{summary}  | {step}, step {number}, {summary}                           |

脚本提取的原始行（含行号和 T3 自带的中文译文）在 [`data/c1-text.tsv`](data/c1-text.tsv)。上表的中文在 T3 译文的基础上按 `design.md` 的术语表改过：侧边栏写作「侧栏」，进行中的状态带「…」。

## 6. 其它逐项替换

| T3 的写法                                                 | 换成                                                                                                  |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `function Foo(props) { … }` 加文件末尾的 `export { Foo }` | `export const Foo = memo(function Foo(props) { … });`                                                 |
| `function Foo<T>(props: Props<T>) { … }`（泛型组件）      | 见 [`phase-2-1.md`](phase-2-1.md#控件同步规程) 的泛型写法                                             |
| 文件末尾的 `export { A, A as B }`（别名）                 | 文件里只导出 `A`；别名写在 `components.ts`：`export { A, A as B } from './components/<目录>/<文件>';` |
| `const FooPortal = FooPrimitive.Portal;`                  | 单独放进 `.ts` 文件（不是 `.tsx`），原样导出                                                          |
| `React.createContext(…)`                                  | 单独放进 `.ts` 文件。`.tsx` 里每个大写开头的导出都会被当成组件检查                                    |
| `React.useCallback(fn, deps)`                             | `usePersistCallback(fn)`，从 `'../../hooks/use-persist-callback'` 引入                                |
| 传给自定义组件的内联箭头函数、对象、数组                  | `usePersistCallback`、`useMemo`，或提到模块顶层的常量                                                 |
| 双引号、行尾风格                                          | 不用手改，`pnpm format` 会处理                                                                        |
| `// oxlint-disable-next-line …` 注释                      | 删掉。那是 T3 的 lint 指令                                                                            |
| `dark:` 变体                                              | 不改。`tokens.css` 里把 `dark` 变体接到了 `data-theme="dark"`                                         |
| `data-slot="…"`                                           | 不改。`styles.css` 里有按它写的选择器                                                                 |
| `sm:`、`max-sm:` 等响应式前缀                             | 不改                                                                                                  |
