# 二-1：停放与地基

> 对应方案 [§4](../t3-ui-port-plan.md#4-阶段二的前提旧代码停放)、[§6.3](../t3-ui-port-plan.md#63-主题与-token)、[§6.4](../t3-ui-port-plan.md#64-基础控件)。开工前先读 [`task-card-rules.md`](task-card-rules.md)，替换表在 [`lookup.md`](lookup.md)。

把旧代码移出 workspace，把 `packages/ui` 换成 T3 的主题和 50 个控件文件。共 50 张卡：停放 1 张、地基 6 张、控件 43 张。

## 顺序与 PR

每个 PR 合入时四条检查命令和两条 Storybook 命令（[任务卡规则 §5](task-card-rules.md#5-验证)）都要通过。应用在这个波次里打不开是预期的（方案 §10），检查不通过不是。

| PR  | 卡                  | 内容                                     | 前置     |
| --- | ------------------- | ---------------------------------------- | -------- |
| 1   | L1                  | 旧代码移到 `legacy/`，渲染进程换成占位页 | V1、D1   |
| 2   | F1 至 F6            | 依赖、token、样式、辅助函数、图标、文案  | PR 1、D1 |
| 3   | 控件第一批（25 张） | 不依赖其它控件的控件                     | PR 2     |
| 4   | 控件第二批（18 张） | 依赖第一批的控件                         | PR 3     |

L1 之后 `packages/ui` 里暂时留着旧的 `button`、`spinner`、`image` 和旧图标，因为渲染进程的启动页还在用。它们在 `C-button`、`C-spinner`、F5 里被替换。

## L1 停放旧代码

| 栏目 | 内容                                                                             |
| ---- | -------------------------------------------------------------------------------- |
| 难度 | 需要判断                                                                         |
| 前置 | V1；D1 里 `legacy` 相关的两条修订已确认                                          |
| 输入 | 方案 §4；`apps/desktop/src/renderer/services.ts`、`services.test.ts`、`startup/` |
| 输出 | 见下面两张表                                                                     |
| 样板 | 无                                                                               |

**步骤**

1. 用 `git mv` 把下表的路径移到 `legacy/` 下，保持原来的相对路径（`packages/session-base` 变成 `legacy/packages/session-base`）。必须用 `git mv`，这样历史能跟过去。

   | 移走                                                                                                                                                                                                                    | 说明                                                                           |
   | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
   | `packages/session-base`、`packages/delegation-base`                                                                                                                                                                     | 整个包                                                                         |
   | `packages/features/agent-conversation`、`agent`、`task-board`、`daemon-status`                                                                                                                                          | 整个包                                                                         |
   | `packages/ui/stories`、`packages/ui/browser`                                                                                                                                                                            | 整个目录，含 62 张视觉基线                                                     |
   | `packages/ui/src/components/` 下除 `button/button.tsx`、`button/button.test.tsx`、`spinner/spinner.tsx`、`image/image.tsx` 以外的全部                                                                                   | 留下的三个组件是启动页和图标的依赖                                             |
   | `packages/ui/src/hooks/` 下除 `use-persist-callback.ts` 及其测试以外的全部                                                                                                                                              |                                                                                |
   | `packages/ui/src/lib/` 下的 `conversation-search-text.ts`、`panel-motion.ts`、`stream-text-advance.ts`                                                                                                                  |                                                                                |
   | `packages/ui/src/scrollbar-visibility.ts` 及其测试                                                                                                                                                                      | T3 的滚动条常显，不需要它                                                      |
   | `packages/ui/src/i18n/ui-messages.ts`                                                                                                                                                                                   | 移走后按第 3 步新建                                                            |
   | `apps/desktop/src/renderer/` 下的 `app.tsx`、`app-top-bar.tsx`、`app-command-palette.tsx`、`use-app-dialogs.ts`、`appearance-command-options.ts`、`appearance-switcher.tsx`、`command-location.ts`、`ui-configuration/` | 旧外框                                                                         |
   | `apps/desktop/src/renderer/startup/impl/jobs/` 下的 `init-composer-preferences-job.ts`、`initialize-ui-configuration-job.ts`、`restore-tabs-job.ts`、`bind-native-navigation-job.ts`                                    | 依赖旧外框的启动 job。方案写的是三个，第四个同样依赖 `IUiConfigurationService` |

2. 修改留下的文件，让它们不再引用移走的东西：

   | 文件                                                                             | 改什么                                                                                                                                                    |
   | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `packages/ui/src/components.ts`                                                  | 只留 `Button`、`Spinner`、`Image` 及它们的类型导出，其余行删掉                                                                                            |
   | `packages/ui/src/index.ts`                                                       | 删掉来源文件已移走的导出行                                                                                                                                |
   | `packages/ui/.storybook/preview.tsx`                                             | 删掉对 `../stories/catalog-navigation`、`../stories/catalog.css`、`registerScrollbarVisibility`、`TooltipProvider` 的引用和用到它们的代码，只保留主题切换 |
   | `packages/ui/.storybook/main.ts`                                                 | `stories` 数组只留 `'../stories/**/*.stories.tsx'`                                                                                                        |
   | `packages/ui/vitest.config.ts`                                                   | `include` 只留 `'src/**/*.test.{ts,tsx}'`                                                                                                                 |
   | `apps/desktop/src/renderer/services.ts`                                          | 删掉全部 `ui-configuration`、`session-base`、`delegation-base`、四个 feature 的 import、注册、ID 和 job；保留 `// new:…` 标记注释                         |
   | `apps/desktop/src/renderer/startup/impl/app-startup-jobs.ts`                     | `appStartupJobs` 改成空数组，类型标注保留                                                                                                                 |
   | `apps/desktop/src/renderer/startup/render-app.tsx`                               | `render(container)` 改为渲染第 4 步的占位页，不再 import `../app`                                                                                         |
   | `apps/desktop/src/renderer/src.ts`                                               | 删掉 `registerScrollbarVisibility` 的 import、调用和 `disposeScrollbarVisibility`                                                                         |
   | `apps/desktop/src/renderer/desktop-i18n.ts`                                      | 删掉只被移走的文件使用的键；`startingApp`、`startupFailedTitle`、`startupTask`、`startupDevtoolsHint`、`retry` 留下                                       |
   | `apps/desktop/src/renderer/services.test.ts`、`startup/impl/app-startup.test.ts` | 删掉针对移走的 service 和 job 的用例和断言，其余不动                                                                                                      |
   | `apps/desktop/package.json`                                                      | 删掉六个依赖：`@batonai/feature-*` 四个、`@batonai/session-base`、`@batonai/delegation-base`                                                              |
   | `biome.json`                                                                     | `files.includes` 加 `"!legacy"`（D1 的条目）                                                                                                              |
   | `scripts/arch/lint-suppressions.mjs`                                             | `skippedDirectories` 加 `'legacy'`（D1 的条目）                                                                                                           |
   | `.gitattributes`                                                                 | 加一行 `legacy/** linguist-vendored=true`                                                                                                                 |
   | `packages/ui/src/styles.css`                                                     | 只删 `@source "../../features";` 和 `@source "../../session-base";` 两行                                                                                  |

3. 新建 `packages/ui/src/i18n/ui-messages.ts`，结构照抄旧文件（`defineMessages('ui', { 'zh-CN': {…}, 'en-US': {…} })`），只放留下的三个组件实际用到的键。用 `grep -rn "t('" packages/ui/src/components` 找；写这张卡时的结果是一个都没有，两种语言都是空对象。
4. 新建 `apps/desktop/src/renderer/shell/shell-placeholder.tsx`，一个 `observer` 包裹的组件，只渲染拖拽区和一行居中的文字，结构照抄 `render-app.tsx` 里 `showStarting` 的 JSX，文字用新键 `shellPlaceholder`（zh-CN「新界面搭建中」，en-US `The new interface is being built`），加进 `desktop-i18n.ts`。
5. 新建 `legacy/README.md`：

   ```markdown
   # 停放的旧代码

   这里是 T3 主页面移植（`docs/t3-ui-port-plan.md`）开始前的应用外框、会话 UI 和共享组件，
   保留原来的相对路径。不在 pnpm workspace 里，不编译、不检查、不维护。

   新框架挂回某个页面时，从这里取逻辑作参考，按新接口重写，不要把这里的文件 import 回去。
   ```

6. 新建 `packages/ui/stories/button.stories.tsx`。CI 还会构建 Storybook 并在浏览器里跑每个 story，一个 story 都没有时这一步会因为找不到测试而失败，所以要留一个：

   ```tsx
   import { Button } from '@batonai/ui/components';
   import type { Meta, StoryObj } from '@storybook/react-vite';

   const meta = { title: 'Controls/Button', component: Button } satisfies Meta<typeof Button>;
   export default meta;
   type Story = StoryObj<typeof meta>;

   export const Default: Story = { args: { children: 'Button' } };
   ```

7. 运行 `pnpm install`（workspace 里少了六个包，`pnpm-lock.yaml` 会变），再运行 `make gen-index`，让 `AGENTS.md` 的模块索引去掉移走的 service。
8. 运行 `pnpm format`、四条检查命令和两条 Storybook 命令（见[任务卡规则 §5](task-card-rules.md#5-验证)）。

**不要做**

- 不要改 `legacy/` 里任何文件的内容，移过去就不再动。
- 不要动 `packages/ui/src/tokens.css`、`icons.ts`、`icons/`、`lib/cn.ts`、`theme/`、`fonts/`、`test-support/`、`format.ts`、`lib/shortcut.ts`、`lib/component-props.ts`。它们留在原位，后面的卡处理。
- 不要动 `packages/bedrock`、`infra`、`data-service`、`proto`，以及渲染进程的 `daemon-endpoint/`、`desktop-bridge/`、`host-file/`、`host-web-preview/`。
- 检查脚本报出 `legacy/` 下的文件时，不要去改那个脚本，停下来问。

**完成标准**

- [ ] `ls packages` 输出 `bedrock data-service features infra proto tsconfig ui`，`ls packages/features` 没有输出。
- [ ] `grep -rn "feature-\|session-base\|delegation-base\|ui-configuration" apps/desktop/src apps/desktop/package.json` 没有输出。
- [ ] `grep -rn "legacy/" apps packages --include='*.ts' --include='*.tsx' --include='*.json'` 没有输出。
- [ ] `ls packages/ui/src/components` 输出 `button image spinner`。
- [ ] `git status --short legacy | grep -v '^R' | grep -v 'legacy/README.md'` 没有输出（除 README 外全部是重命名）。
- [ ] `ls packages/ui/stories` 输出 `button.stories.tsx`。
- [ ] 四条检查命令和两条 Storybook 命令通过。

**停下来问**

- 留下的文件 import 了要移走的文件，而上面的表没有提到它。
- `services.test.ts` 或 `app-startup.test.ts` 删掉旧用例后一个用例都不剩。
- `pnpm lint` 里的 `gen-index --check`、`deadcode` 或别的检查报出 `legacy/` 下的路径。
- `.storybook/` 下除 `preview.tsx`、`main.ts` 以外的文件引用了移走的东西，或者两条 Storybook 命令失败的原因不在本卡改过的文件里。
- `packages/features` 变成空目录后，`pnpm-workspace.yaml` 的 `packages/features/*` 让某条命令报错。

## F1 至 F6 地基

六张卡按顺序做，放在一个 PR 里，每张卡一个提交。

| 卡  | 难度     | 输出                                                            | 做什么                                    |
| --- | -------- | --------------------------------------------------------------- | ----------------------------------------- |
| F1  | 机械     | `packages/ui/package.json`、`pnpm-lock.yaml`                    | 加依赖                                    |
| F2  | 需要判断 | `packages/ui/src/tokens.css`                                    | 从头重写为 T3 的 token                    |
| F3  | 需要判断 | `packages/ui/src/styles.css`                                    | 从头重写：Tailwind 映射、全局规则、工具类 |
| F4  | 机械     | `packages/ui/src/lib/`、`hooks/`、`components/animated-height/` | 搬 8 个辅助文件，改 `cn`                  |
| F5  | 机械     | `packages/ui/src/icons.ts`、`icons/`                            | 图标改由 Lucide 提供                      |
| F6  | 机械     | `packages/ui/src/i18n/ui-messages.ts`                           | 加入 `lookup.md` §5 的全部键              |

### F1 依赖

在 `packages/ui/package.json` 的 `dependencies` 里加三项，版本写精确值，然后 `pnpm install`：

| 包                 | 版本      | 来源                                   |
| ------------------ | --------- | -------------------------------------- |
| `@base-ui/react`   | `1.9.0`   | T3 基线的 `pnpm-lock.yaml`             |
| `lucide-react`     | `0.564.0` | 同上                                   |
| `@daypicker/react` | `10.0.1`  | 同上。`react-day-picker` 留到二-6 再删 |

`class-variance-authority`、`tailwind-merge`、`tailwindcss`、`clsx` 已经有，版本不动。完成标准：`pnpm test:boundaries` 通过（UI-DEP-01 允许这三个包出现在 `packages/ui`）。

### F2 tokens.css

输入是 `vendor/t3code/apps/web/src/index.css` 和 [`data/tokens.tsv`](data/tokens.tsv)（111 个 token 的亮、暗、侧栏取值）。现有 `tokens.css` 的 981 行全部删除，新文件按这个顺序写：

1. 第一行：`@custom-variant dark (&:is([data-theme="dark"], [data-theme="dark"] *));`
2. 把 `index.css` 里的三个块原样抄进来：`:root` 的几何与滚动条块（搜索 `--app-scrollbar-width: 6px;`）、`:root` 的颜色块（搜索 `color-scheme: light;`）连同它里面的 `@variant dark`、`[data-app-sidebar]` 块、`:root` 的 diff 颜色块（搜索 `--diff-addition: var(--success);`）。
3. 对抄进来的内容做四个替换：

   | 原来                                                    | 换成             | 例                                                 |
   | ------------------------------------------------------- | ---------------- | -------------------------------------------------- |
   | 声明的属性名 `--X:`                                     | `--baton-X:`     | `--background:` 变成 `--baton-background:`         |
   | 值里的 `var(--X)`，`X` 在 `tokens.tsv` 第一列           | `var(--baton-X)` | `var(--foreground)` 变成 `var(--baton-foreground)` |
   | 值里的 `var(--contrast-X)`                              | `var(--baton-X)` | 方案 §6.3：对比度系统不搬                          |
   | 值里的 `var(--color-zinc-900)` 这类 Tailwind 调色板变量 | 不改             | 新 `styles.css` 不清空默认调色板（N5）             |

4. 删掉这些声明：`--appearance-contrast-*`、`--read-aloud-*`、`--guest*`、`--terminal-*`、`--diffs-*`、`--html-preview-max-width`。
5. `--radius: 0.5rem` 换成一组圆角 token：

   ```css
   --baton-radius-2xs: 3px;
   --baton-radius-xs: 2px;
   --baton-radius-sm: 4px;
   --baton-radius-md: 6px;
   --baton-radius-lg: 8px;
   --baton-radius-xl: 12px;
   --baton-radius-2xl: 16px;
   --baton-radius-3xl: 20px;
   --baton-radius-full: 9999px;
   --baton-radius-control: 0.5rem;
   --baton-radius-inherit: inherit;
   --baton-radius-sm-inner: calc(var(--baton-radius-sm) - 1px);
   --baton-radius-md-inner: calc(var(--baton-radius-md) - 1px);
   --baton-radius-lg-inner: calc(var(--baton-radius-lg) - 1px);
   --baton-radius-xl-inner: calc(var(--baton-radius-xl) - 1px);
   --baton-radius-2xl-inner: calc(var(--baton-radius-2xl) - 1px);
   --baton-radius-control-inner: calc(var(--baton-radius-control) - 1px);
   ```

6. 在 `:root` 的颜色块里加两个语义色：`--baton-on-solid: #fff;`、`--baton-scrim: #000;`。亮暗主题同值。
7. 加上 [`lookup.md` §2](lookup.md#2-颜色) 末尾那段 `[data-slot="badge"]` 规则。
8. F3 里凡是含色值或颜色函数的值，都在这里定义成 `--baton-*` 变量（见 F3 第 3 步）。

完成标准：`grep -c -- '--baton-' packages/ui/src/tokens.css` 大于 120；`grep -n -- '--contrast-\|--appearance-' packages/ui/src/tokens.css` 没有输出；`tokens.tsv` 第二列非空的每个 token 都有对应的 `--baton-` 声明。

### F3 styles.css

现有 `styles.css` 的 1358 行全部删除（44 个 `ring-shadow*` 工具类随之消失）。新文件的内容：

1. 开头五行：`@import "tailwindcss";`、`@import "./fonts/inter/inter.css";`、`@import "./tokens.css";`、`@source "./components";`、`@source "./icons";`。不写 `--color-*: initial`。
2. `@theme` 和 `@theme inline` 两个块，从 `index.css` 抄（搜索 `@theme {` 和 `@theme inline {`）。替换规则：
   - `--color-<名>: var(--contrast-X)` 和 `--color-<名>: var(--X)` 都写成 `--color-<名>: var(--baton-X)`。
   - 加两行：`--color-on-solid: var(--baton-on-solid);`、`--color-scrim: var(--baton-scrim);`。
   - 删掉 `--color-guest*` 三行。
   - 圆角改成 `--radius-*: initial;` 加 `--radius-xs` 到 `--radius-3xl` 七行，各指向同名的 `--baton-radius-*`。
   - 字号 `--text-2xs` 到 `--text-5xs` 及其行高、`--ease-drawer`、动画和 `@keyframes` 原样保留。
3. 值里含 `rgb(`、`#`、`color-mix(` 等的声明（`--shadow-composer`、`--inset-shadow-control-*`、`--background-image-composer-seam-*`、`--color-zinc-25`），UI-COLOR-01 不允许出现在 `styles.css`。做法固定：在 `tokens.css` 里定义 `--baton-<同名>`，值照抄；`styles.css` 里写 `--<同名>: var(--baton-<同名>);`。`@utility` 里的颜色表达式同样处理，变量名用 `--baton-<工具类名>-<用途>`。
4. `@layer base` 里的全局规则，从 `index.css` 第一个 `@layer base {` 块里抄这几条：`* { @apply border-border outline-ring/50; }`、`outline-offset: -2px` 那条、`[data-base-ui-inert]` 那条、三个 popup 的 `:focus` 那条、`html, body` 的背景、`body` 的文字色。依赖 D1 里「焦点样式采用 T3」的条目已确认。
5. 滚动条规则：搜索 `--app-scrollbar-width` 被使用的地方，抄相关的全局规则。
6. 十个工具类，逐个从 `index.css` 的 `@utility` 抄：`surface-glass`、`dialog-glass`、`dropdown-glass`、`dialog-backdrop`、`topbar-scroll-fade`、`virtualized-scroll-fade`、`live-tool-shine`、`visible-animate-spin`、`live-activity-focus`（及 `-counter`、`-aligned`）、`surface-grain`。
7. `index.css` 里其余的规则（Clerk、朗读高亮、预览宽度、`.wco`、stage art 等）不抄。属于后面某个模块的组件级规则，由那个模块的卡再搬。

完成标准：`pnpm test:boundaries` 对 `packages/ui/src/styles.css` 没有 UI-COLOR-01、UI-RADIUS-01；`grep -c 'ring-shadow' packages/ui/src/styles.css` 输出 `0`；`pnpm --filter @batonai/ui build:storybook` 能构建。

停下来问：Tailwind 报 `dark` 变体未定义、报某个 `var(--color-*)` 无法解析，或构建后留下的旧 `button` 明显失去样式（它引用的旧 token 已经不存在，属于预期；`C-button` 会替换它，但要在报告里写明）。

### F4 辅助函数

逐个搬，文件名改 kebab-case，内容除 import 和文案外不改，`.tsx` 里的组件包上 `memo`：

| 上游（`vendor/t3code/apps/web/src/`）           | 目标（`packages/ui/src/`）                        | 改动                                                                                     |
| ----------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `lib/visibleAnimation.ts`                       | `lib/visible-animation.ts`                        | 无                                                                                       |
| `lib/observeResize.ts`                          | `lib/observe-resize.ts`                           | 无                                                                                       |
| `lib/safePolygon.ts`、`lib/safePolygon.test.ts` | `lib/safe-polygon.ts`、`lib/safe-polygon.test.ts` | 无                                                                                       |
| `lib/ownerWindow.ts`                            | `lib/owner-window.ts`                             | 无                                                                                       |
| `lib/windowControlsOverlay.ts`                  | `lib/window-controls-overlay.ts`                  | 只搬 `useNativeTitlebarHeight` 和它用到的函数；`isElectron` 恒为真，直接删掉这个分支条件 |
| `lib/accessibilityAnnouncements.ts`             | `lib/accessibility-announcements.ts`              | 两句文案换成 `uiMessages.t('sidebarShown')`、`uiMessages.t('sidebarHidden')`             |
| `hooks/useMediaQuery.ts`                        | `hooks/use-media-query.ts`                        | 无                                                                                       |
| `hooks/useResizeDrag.ts`                        | `hooks/use-resize-drag.ts`                        | 无                                                                                       |
| `components/AnimatedHeight.tsx`                 | `components/animated-height/animated-height.tsx`  | 包 `memo`，在 `components.ts` 导出                                                       |

`lib/cn.ts`：`extendTailwindMerge` 的配置换成 T3 的（`vendor/t3code/apps/web/src/lib/utils.ts` 开头）：`theme.text` 为 `['2xs', '3xs', '4xs', '5xs']`，`classGroups` 为 `{ 'bg-image': [{ bg: ['composer-seam-below', 'composer-seam-above'] }] }`，删掉 `ring-shadow` 的分组和冲突表。`clsx` 的用法不变。`cn.test.ts` 里针对旧字号名和 `ring-shadow` 的用例改成针对 `text-2xs`。

删除 `vendor/t3code/` 里对应的 10 个文件（`lib/utils.ts` 不删，后面的模块还要用它别的函数），更新 `MANIFEST.tsv`。

### F5 图标

1. `packages/ui/src/icons.ts` 重写为三段：
   - 留下的品牌与 Provider 标识：`AntigravityLogo`、`BatonMark`、`ClaudeLogo`、`OpenAIBlossom`，import 路径不变。
   - `export type { LucideProps } from 'lucide-react';`
   - 一条 `export { … } from 'lucide-react';`，列出 [`data/icons.tsv`](data/icons.tsv) 里 `kind` 为 `icon` 的全部 154 个 `export_as`，按字母序。
2. 用 `git mv` 把 `packages/ui/src/icons/` 下不再被 `icons.ts` 引用的文件移到 `legacy/packages/ui/src/icons/`。四个标识文件 import 的文件（用 `grep -n "from '\./" ` 逐个看）留下。
3. 留下的旧 `spinner.tsx` 用的 `LoaderCircle` 现在来自 Lucide，属性可能对不上。对不上时只做最小修改让它通过类型检查，`C-spinner` 会整个替换它。

依赖默认决定 N1，动手前确认。完成标准：`grep -c "lucide-react" packages/ui/src/icons.ts` 输出 `2`；`pnpm typecheck` 通过。

### F6 文案

在 `packages/ui/src/i18n/ui-messages.ts` 的 `zh-CN` 和 `en-US` 里加入 [`lookup.md` §5](lookup.md#5-文案) 表里的 22 个键，取值照抄。已经存在的键（`loading` 等）以 `lookup.md` 为准。完成标准：两种语言的键集合相同；`pnpm lint` 没有 UI-COPY-01。

## 控件同步规程

43 张控件卡共用这一套步骤，每张卡的差别只有输入文件和下一节的特别说明。卡号是 `C-<目录>`。

| 栏目 | 内容                                                                                                                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 前置 | F1 至 F6；卡片表里「依赖的控件」列出的卡                                                                                                     |
| 输入 | `vendor/t3code/apps/web/src/components/ui/<上游文件>`；[`data/c1-parts.tsv`](data/c1-parts.tsv) 里 `upstream` 等于该文件的行                 |
| 输出 | `c1-parts.tsv` 的 `target` 列给出的文件；`<目录>/<目录>.test.tsx`；`packages/ui/stories/<目录>.stories.tsx`；`packages/ui/src/components.ts` |

**步骤**

1. 在 `c1-parts.tsv` 里找出这个上游文件的全部行。每行是文件里的一个顶层定义，`target` 是它要去的文件。
2. 同名目录已经存在的（`button`、`spinner`），先用 `git mv` 把旧文件移到 `legacy/packages/ui/src/components/<目录>/`。
3. 按 `kind` 逐行处理：

   | `kind`           | 怎么写                                                                                         |
   | ---------------- | ---------------------------------------------------------------------------------------------- |
   | `component`      | 一个 `.tsx` 文件，`export const X = memo(function X(…) { … });`，函数体照搬                    |
   | `primitive`      | 一个 `.ts` 文件，原样的一行 `export const X = Primitive.Y;`                                    |
   | `context`        | 一个 `.ts` 文件。被两个以上部件使用时才单独成文件                                              |
   | `variants`       | 导出的：一个 `.ts` 文件。不导出的：和使用它的组件放在同一个文件                                |
   | `hook`、`helper` | 导出的：一个 `.ts` 文件。不导出的：和使用它的部件放在同一个文件；两个部件都用时单独成文件      |
   | `type`           | 和使用它的部件放在同一个文件；要导出的用 `export type`                                         |
   | `alias of X`     | 不建文件。在 `components.ts` 里写 `export { X, X as 别名 } from './components/<目录>/<文件>';` |

4. 每个新文件按 [`lookup.md`](lookup.md) 的六张表逐项替换：import、颜色、圆角、图标、文案、其它。className 里对照表没提到的部分一个字符都不改。
5. 泛型组件（`Dialog`、`AlertDialog`、`Sheet`、`Menu`、`Popover`、`Tooltip`、`Select`、`Combobox` 的根部件）不能直接包 `memo`，否则类型参数会丢。写成：

   ```tsx
   function DialogRoot<Payload>(props: DialogPrimitive.Root.Props<Payload>) {
     return <DialogPrimitive.Root data-slot="dialog" {...props} />;
   }

   export const Dialog = memo(DialogRoot) as typeof DialogRoot;
   ```

6. 在 `packages/ui/src/components.ts` 里为每个导出的名字加一行，按目录名的字母序插入，指到具体文件。
7. 写一个测试文件 `<目录>/<目录>.test.tsx`，至少三个断言：渲染出带 `data-slot` 的元素；调用方传入的 `className` 被合并进去；一个该控件特有的行为（一个变体的类、一个 ARIA 属性、一次点击后的状态）。上游有同名测试的（`combobox`、`middle-truncate`），把它的用例改写过来。
8. 写一个 story 文件 `packages/ui/stories/<目录>.stories.tsx`：每个变体一个 story，文案用中文，遵守 `design.md` 的文案规则。
9. 删除 `vendor/t3code/` 里这张卡的上游文件及其同名测试，把 `MANIFEST.tsv` 里对应行的 `status` 改成 `rewritten`。
10. 运行 `pnpm format`、四条检查命令和两条 Storybook 命令；再运行 `python3 docs/t3-ui-port/tools/t3_vendor.py verify --manifest vendor/t3code/MANIFEST.tsv --dest vendor/t3code`。

**样板：`spinner`**（上游 42 行，含图标、文案、variants、辅助函数。未经编译验证，第一张控件卡的执行者要把它跑通并在报告里写明改了什么）

```tsx
// packages/ui/src/components/spinner/spinner.tsx
import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithoutRef, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { LoaderCircle } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';

// No default size: inside a Button the parent's svg rule sizes the glyph.
const spinnerVariants = cva('motion-safe:visible-animate-spin', {
  variants: {
    size: { xs: 'size-3', sm: 'size-3.5', md: 'size-4', lg: 'size-5' },
    tone: { current: '', muted: 'text-muted-foreground' },
  },
  defaultVariants: { tone: 'current' },
});

type SpinnerProps = ComponentPropsWithoutRef<typeof LoaderCircle> &
  VariantProps<typeof spinnerVariants>;

export const Spinner = memo(function Spinner({ className, size, tone, ...props }: SpinnerProps) {
  const t = useTranslator(uiMessages);
  return (
    <LoaderCircle
      aria-label={t('loading')}
      ref={observeVisibleAnimation}
      className={cn(spinnerVariants({ size, tone }), className)}
      role="status"
      {...props}
    />
  );
});
```

```tsx
// packages/ui/src/components/spinner/spinner.test.tsx
import assert from 'node:assert/strict';
import { expect, it } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { Spinner } from './spinner';

it('announces loading and merges the size, tone and caller classes', async () => {
  const { container } = await renderUi(<Spinner size="sm" tone="muted" className="mx-1" />);
  const spinner = container.querySelector('[role="status"]');
  assert(spinner);
  expect(spinner.getAttribute('aria-label')).toBe('加载中…');
  expect(spinner.classList.contains('size-3.5')).toBe(true);
  expect(spinner.classList.contains('text-muted-foreground')).toBe(true);
  expect(spinner.classList.contains('mx-1')).toBe(true);
});
```

```tsx
// packages/ui/stories/spinner.stories.tsx
import { Spinner } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = { title: 'Controls/Spinner', component: Spinner } satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner size="xs" />
      <Spinner size="sm" />
      <Spinner size="md" />
      <Spinner size="lg" />
    </div>
  ),
};

export const Muted: Story = { args: { size: 'md', tone: 'muted' } };
```

```ts
// packages/ui/src/components.ts 里的一行
export { Spinner } from './components/spinner/spinner';
```

**每张控件卡的完成标准**

- [ ] `c1-parts.tsv` 里该上游文件每个 `exported` 为 `yes` 的名字，都能从 `@batonai/ui/components` 引入。
- [ ] 新文件里 `grep -n "lucide-react\|gt-react\|~/\|@t3tools\|useCallback\|oxlint"` 没有输出。
- [ ] 每个 `.tsx` 不超过 200 行，只导出一个大写开头的名字。
- [ ] 上游文件已从 `vendor/t3code/` 删除，`verify` 通过。
- [ ] 四条检查命令和两条 Storybook 命令通过。
- [ ] 对照 D7 的 `control-<目录>-light.png`、`control-<目录>-dark.png`，在 Storybook 里看不出差异；看得出的写进报告的「偏离」。

## 控件卡片表

第一批 25 张互不依赖，可以并行。第二批按表里的顺序做。

| 卡                           | 上游文件                                                                 | 行数 | 输出文件数 | 依赖的控件                                                 | 难度     |
| ---------------------------- | ------------------------------------------------------------------------ | ---- | ---------- | ---------------------------------------------------------- | -------- |
| C-alert                      | `alert.tsx`                                                              | 157  | 4          | 无                                                         | 机械     |
| C-badge                      | `badge.tsx`                                                              | 59   | 2          | 无                                                         | 需要判断 |
| C-button                     | `button.tsx`                                                             | 148  | 3          | 无                                                         | 需要判断 |
| C-calendar                   | `calendar.tsx`                                                           | 140  | 1          | 无                                                         | 需要判断 |
| C-checkbox                   | `checkbox.tsx`                                                           | 109  | 2          | 无                                                         | 机械     |
| C-collapsible                | `collapsible.tsx`                                                        | 43   | 3          | 无                                                         | 机械     |
| C-collapsible-section-header | `collapsible-section-header.tsx`                                         | 54   | 2          | 无                                                         | 机械     |
| C-empty                      | `empty.tsx`                                                              | 122  | 6          | 无                                                         | 机械     |
| C-input                      | `input.tsx`                                                              | 80   | 1          | 无                                                         | 机械     |
| C-kbd                        | `kbd.tsx`                                                                | 38   | 2          | 无                                                         | 机械     |
| C-label                      | `label.tsx`                                                              | 22   | 1          | 无                                                         | 机械     |
| C-middle-truncate            | `middle-truncate.tsx`                                                    | 186  | 2          | 无                                                         | 机械     |
| C-number-field               | `number-field.tsx`                                                       | 95   | 5          | 无                                                         | 机械     |
| C-overlay-support            | `closing-positioner.tsx`、`open-popups.tsx`、`portal-container.ts`       | 67   | 8          | 无                                                         | 需要判断 |
| C-picker-row-content         | `picker-row-content.tsx`                                                 | 40   | 1          | 无                                                         | 机械     |
| C-radio-group                | `radio-group.tsx`                                                        | 34   | 2          | 无                                                         | 机械     |
| C-refresh-icon               | `refresh-icon.tsx`                                                       | 38   | 1          | 无                                                         | 机械     |
| C-scroll-area                | `scroll-area.tsx`                                                        | 124  | 3          | 无                                                         | 机械     |
| C-separator                  | `separator.tsx`                                                          | 19   | 1          | 无                                                         | 机械     |
| C-skeleton                   | `skeleton.tsx`                                                           | 26   | 1          | 无                                                         | 机械     |
| C-spinner                    | `spinner.tsx`                                                            | 42   | 1          | 无                                                         | 机械     |
| C-standalone-page            | `standalone-page.tsx`                                                    | 37   | 2          | 无                                                         | 需要判断 |
| C-switch                     | `switch.tsx`                                                             | 39   | 1          | 无                                                         | 需要判断 |
| C-textarea                   | `textarea.tsx`                                                           | 60   | 1          | 无                                                         | 机械     |
| C-toggle                     | `toggle.tsx`                                                             | 53   | 2          | 无                                                         | 机械     |
| C-group                      | `group.tsx`                                                              | 72   | 3          | separator                                                  | 机械     |
| C-input-group                | `input-group.tsx`                                                        | 120  | 3          | input                                                      | 需要判断 |
| C-toggle-group               | `toggle-group.tsx`                                                       | 78   | 2          | toggle                                                     | 机械     |
| C-popover                    | `popover.tsx`                                                            | 169  | 6          | overlay-support                                            | 需要判断 |
| C-tooltip                    | `tooltip.tsx`                                                            | 225  | 9          | overlay-support                                            | 需要判断 |
| C-select                     | `select.tsx`                                                             | 242  | 9          | overlay-support                                            | 需要判断 |
| C-autocomplete               | `autocomplete.tsx`                                                       | 269  | 13         | input、overlay-support、scroll-area                        | 需要判断 |
| C-combobox                   | `combobox.tsx`                                                           | 332  | 12         | input、overlay-support、scroll-area                        | 需要判断 |
| C-dialog                     | `dialog-styles.ts`、`dialog.tsx`                                         | 309  | 22         | button、overlay-support、scroll-area                       | 需要判断 |
| C-menu                       | `menu.tsx`                                                               | 453  | 18         | button、input、overlay-support、spinner                    | 需要判断 |
| C-alert-dialog               | `alert-dialog.tsx`                                                       | 167  | 10         | dialog、overlay-support                                    | 需要判断 |
| C-sheet                      | `sheet.tsx`                                                              | 177  | 8          | button、dialog、overlay-support                            | 需要判断 |
| C-wizard                     | `wizard.tsx`                                                             | 160  | 5          | dialog、scroll-area                                        | 需要判断 |
| C-command                    | `command.tsx`                                                            | 322  | 20         | autocomplete、button、dialog、kbd、overlay-support         | 需要判断 |
| C-shared-tooltip             | `shared-tooltip.tsx`                                                     | 567  | 4          | tooltip                                                    | 需要设计 |
| C-panel-tab-close-button     | `panel-tab-close-button.tsx`                                             | 35   | 1          | shared-tooltip                                             | 机械     |
| C-sidebar                    | `sidebar.tsx`、`sidebarState.ts`                                         | 1050 | 22         | button、input、scroll-area、shared-tooltip、sheet、tooltip | 需要设计 |
| C-toast                      | `anchoredCopyToast.ts`、`toast.logic.ts`、`toast.tsx`、`toastHelpers.ts` | 1064 | 19         | button、overlay-support、shared-tooltip、spinner           | 需要设计 |

合计 22 张机械、18 张需要判断、3 张需要设计，输出 244 个实现文件。每个控件的图标、文案数、`dark:` 数、违规类名见 [`data/c1-controls.tsv`](data/c1-controls.tsv)。

## 需要特别处理的控件

标「需要判断」而下面没有单独列出的控件，判断点都是同一类：含泛型根部件（用规程第 5 步的写法）、含 context（单独放 `.ts` 文件）、含多个不导出的辅助定义（按规程第 3 步决定放哪）。

| 控件              | 特别之处                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `button`          | 被 102 个文件使用，先做。10 个黑白色类按 `lookup.md` §2 替换。旧 `button/file-picker-button.tsx` 及其测试随旧 `button.tsx` 一起移到 `legacy/`                   |
| `badge`           | `label` 变体的四个类换成两个，见 `lookup.md` §2                                                                                                                 |
| `switch`          | 滑块圆角按默认决定 N4 处理，见 `lookup.md` §3。`menu` 里的开关项同样处理                                                                                        |
| `calendar`        | 用 `@daypicker/react`。`useFormattingLocale()` 换成 `useLocale()`                                                                                               |
| `standalone-page` | 品牌位：`<T3Wordmark …/>` 和后面的 `Code` 字样整段换成 `<BatonMark className="h-4 w-auto shrink-0 text-foreground" aria-hidden />`，`aria-label` 改为 `BatonAI` |
| `overlay-support` | 三个上游文件合进一个目录。`PopupActionsContext`、`PortalContainerContext` 各自一个 `.ts` 文件                                                                   |
| `dialog`          | `dialog-styles.ts` 里的 `bg-black/75` 换成 `bg-scrim/75`。22 个输出文件，逐个对 `c1-parts.tsv`，不要漏别名（`DialogOverlay`、`DialogContent`）                  |
| `wizard`          | 7 个黑白色类。三句文案带变量，见 `lookup.md` §5                                                                                                                 |

三张「需要设计」的卡，先由强模型或人按下面的约束出设计，评审后再拆卡：

| 控件             | 为什么不能照搬                                                                                                                                                                                | 设计约束                                                                                                                                                                                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared-tooltip` | `SharedTooltipProvider` 一个组件 276 行，超过上限                                                                                                                                             | 把指针追踪、延迟计时、安全多边形判断拆成不超过三个 hook。对外的 `SharedTooltipProvider`、`SharedTooltipTrigger` 及其 props 不变，因为有 61 个文件在用                                                                                                                                                             |
| `sidebar`        | 开合状态和宽度直接读写 `localStorage`（`useLocalStorage`），读取 T3 的客户端设置（`useClientSettings`），用 `effect/Schema` 校验。`SidebarRail` 一个组件 180 行                               | 持久化移出控件：`SidebarProvider` 改成受控加回调（`open`、`defaultOpen`、`onOpenChange`、`width`、`onWidthChange`），由二-2 的外框经展示数据服务保存。去掉 `storageKey`、`Schema`、`useClientSettings`。其余 16 个部件的名字和 className 不变                                                                     |
| `toast`          | 通知带「所属会话」：用 `ScopedThreadRef`、`ThreadId`（`@t3tools/contracts`）标记，读 `composerDraftStore`、`useThreadRouteTarget`、`threadPopoutStore` 判断当前会话，只显示属于当前会话的通知 | 把会话换成不透明的字符串：通知数据里的 `threadRef`、`threadId` 合并成 `scopeKey?: string`；当前作用域由 `ToastProvider` 的 `activeScopeKey` 属性传入，由外框提供。复制错误信息的按钮改用 `navigator.clipboard` 加 `lookup.md` §5 的四个键，不搬 `useCopyToClipboard`。`toast.logic.ts` 的纯函数和它的布局算法照搬 |
