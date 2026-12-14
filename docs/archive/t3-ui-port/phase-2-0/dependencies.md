# 二-0 D2：依赖清单与许可核实

> 日期：2026-12-12
> 排除不带入的上游依赖：`@t3tools/*`、`effect`、`@effect/*`、`gt-react`、`gt-i18n`、`zustand`、`@tanstack/react-router`、`@clerk/*`、`vite-plus`、`@pierre/words`（见下节决策；`@pierre/diffs` 与 `@pierre/trees` 已随 PR 评审页面移植纳入 `packages/ui`）。

## 依赖总表

| 包名                       | 引用文件数 | T3 基线版本  | BatonAI 现状              | 落到哪个包            | 许可       | 上游有补丁 | 首次使用的波次 |
| -------------------------- | ---------: | ------------ | ------------------------- | --------------------- | ---------- | ---------- | -------------- |
| `react`                    |        364 | 19.3.1       | 19.3.1 (`catalog:`)       | 已有                  | MIT        | 无         | 二-1           |
| `react-dom`                |         21 | 19.3.1       | 19.3.1 (`catalog:`)       | 已有                  | MIT        | 无         | 二-1           |
| `lucide-react`             |        158 | 0.564.0      | 无                        | `packages/ui`         | ISC        | 无         | 二-1           |
| `@base-ui/react`           |         53 | 1.9.0        | 无                        | `packages/ui`         | MIT        | 无         | 二-1           |
| `@daypicker/react`         |          1 | 10.0.1       | `react-day-picker` 10.0.2 | `packages/ui`         | MIT        | 无         | 二-1           |
| `class-variance-authority` |         15 | 0.7.1        | 0.7.1                     | `packages/ui`（已有） | Apache-2.0 | 无         | 二-1           |
| `tailwind-merge`           |          1 | 3.4.0        | 3.7.0                     | `packages/ui`（已有） | MIT        | 无         | 二-1           |
| `@tiptap/core`             |         11 | 3.31.3       | 无                        | `packages/ui`         | MIT        | 无         | 二-3c          |
| `@tiptap/pm`               |         37 | 3.31.3       | 无                        | `packages/ui`         | MIT        | 无         | 二-3c          |
| `@tiptap/react`            |          3 | 3.31.3       | 无                        | `packages/ui`         | MIT        | 无         | 二-3c          |
| `@tiptap/starter-kit`      |          6 | 3.31.3       | 无                        | `packages/ui`         | MIT        | 无         | 二-3c          |
| `unified`                  |         11 | 11.0.5       | 11.0.5                    | `packages/ui`（已有） | MIT        | 无         | 二-4a          |
| `remark-parse`             |          8 | 11.0.0       | 11.0.0                    | `packages/ui`（已有） | MIT        | 无         | 二-4a          |
| `remark-gfm`               |          4 | 4.0.1        | 4.0.1                     | `packages/ui`（已有） | MIT        | 无         | 二-4a          |
| `react-markdown`           |       已有 | —            | 10.1.0                    | `packages/ui`（已有） | MIT        | 无         | 二-4a          |
| `@pierre/diffs`            |         PR | 1.7.0-beta.4 | 按 PR 方案 R7 引入        | `packages/ui`         | Apache-2.0 | 先不带补丁 | PR 二-2        |
| `@pierre/trees`            |         PR | 1.0.0        | 按 PR 方案 R7 引入        | `packages/ui`         | Apache-2.0 | 无         | PR 二-2        |

## 专项核实与决定

1. **`@pierre/words`（方案 §9 Q7）**：上游仅在 `apps/web/src/markdown/wordsHast.ts` 1 个文件引用本地 fork 压缩包。决定**不引入本地 tarball**，Markdown 渲染使用 BatonAI 已有的 `react-markdown` + `remark-gfm` + `unified` 管线，零额外二进制包风险。
2. **`@pierre/diffs` 与 `@pierre/trees`（PR 方案 R7 / Q2）**：主页面移植阶段未引入；PR 评审页面移植确认引入精确版本 `@pierre/diffs@1.7.0-beta.4` 与 `@pierre/trees@1.0.0`（均为 Apache-2.0），集中封装在 `packages/ui/src/components/code-review/` 并由 `UI-IMPORT-01` 限制仅限 `packages/ui` 引用。上游 472 行补丁仅处理多窗口弹出后的 shadow root 样式迁移，BatonAI 无多窗口弹出，先不引入。
3. **`@legendapp/list`**：上游打了 pnpm patch；BatonAI 已在 `packages/ui` 具备 `@tanstack/react-virtual`（MIT，无 patch），同时保留可随时接入的清晰虚拟列表边界。
4. **`@daypicker/react`**：引入 `10.0.1` 用于新 `Calendar` 控件；`react-day-picker` 留到二-6 统一清理。
5. **许可证核实**：上表全部依赖均为 MIT、Apache-2.0 或 ISC，无不兼容许可。
