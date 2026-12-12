# 二-0：规范与配置修订稿

> 日期：2026-12-12
> 对应方案：`docs/t3-pr-review-port-plan.md` §7

| 编号   | 文件                                                                 | 改动                                                                                                               | 波次      |
| ------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------- |
| PR-R01 | `biome.json`、`scripts/arch/lint-suppressions.mjs`、`.gitattributes` | 加入 `vendor` 忽略与标记；二-4 随 `vendor/t3code/` 删除一并回退                                                    | 一 / 二-4 |
| PR-R02 | `docs/t3-ui-port/tools/t3_vendor.py`                                 | 支持参数化与 `pr-review` profile（主页面清单回归保持 1101 文件一致）                                               | 一        |
| PR-R03 | `docs/architecture.md` §9.8                                          | 补充 GitHub / PR 领域词汇表                                                                                        | 二-0      |
| PR-R04 | `docs/t3-ui-port/phase-2-0/dependencies.md`                          | 更新 `@pierre/diffs`（`1.7.0-beta.4`）与 `@pierre/trees`（`1.0.0`）引入决定与许可说明                              | 二-0      |
| PR-R05 | `packages/proto/package.json`                                        | `exports` 增加 `"./daemon/v1/github": "./src/batonai/daemon/v1/github_pb.ts"`                                      | 二-1      |
| PR-R06 | `scripts/arch/ui-boundaries.mjs`（+ `scripts/arch-check-test.mjs`）  | `UI-IMPORT-01` / `UI-DEP-01` 的 `uiLibraries` 正则加入 `@pierre/[^/]+`，限制 `@pierre/*` 仅在 `packages/ui` 内引用 | 二-1      |
| PR-R07 | `scripts/new-feature.mjs`                                            | 模板路径 `example` 从已停放的 `packages/features/daemon-status` 改为 `packages/features/conversation`              | 二-1      |
| PR-R08 | `AGENTS.md`、`design.md`                                             | 运行 `make gen-index` 更新模块索引；在 `design.md` 补充 PR 页面共享组合与验收项                                    | 二-4      |

## 关键改动对照

### PR-R05 `packages/proto/package.json`

```diff
     "./daemon/v1/project": "./src/batonai/daemon/v1/project_pb.ts",
-    "./daemon/v1/issue": "./src/batonai/daemon/v1/issue_pb.ts"
+    "./daemon/v1/issue": "./src/batonai/daemon/v1/issue_pb.ts",
+    "./daemon/v1/github": "./src/batonai/daemon/v1/github_pb.ts"
```

### PR-R06 `scripts/arch/ui-boundaries.mjs`

```diff
 const uiLibraries =
-  /^(?:lucide-react|@phosphor-icons\/react|shadcn(?:-ui)?|@shadcn\/[^/]+|radix-ui|@radix-ui\/[^/]+|@base-ui\/[^/]+)(?:\/|$)/;
+  /^(?:lucide-react|@phosphor-icons\/react|shadcn(?:-ui)?|@shadcn\/[^/]+|radix-ui|@radix-ui\/[^/]+|@base-ui\/[^/]+|@pierre\/[^/]+)(?:\/|$)/;
```

> 注：`scripts/arch/frontend-rules.mjs` 通过扫描 `packages/features/` 目录动态识别所有 feature 包，无需额外硬编码 `feature-pull-request`。

### PR-R07 `scripts/new-feature.mjs`

```diff
-const example = 'packages/features/daemon-status';
+const example = 'packages/features/conversation';
```
