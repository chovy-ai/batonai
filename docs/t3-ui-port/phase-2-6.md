# 二-6：清理与定稿

> 对应方案 §7「二-6 清理」。前置：二-5。

## 任务卡

| 卡号 | 内容                                                                                                                                                   | 输出                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| CLN1 | 移除 `vendor/t3code/`、移除 `biome.json` 中的 `"!vendor"`、移除 `lint-suppressions.mjs` 中的 `'vendor'`、移除 `.gitattributes` 中的 `vendor/t3code/**` | 仓库根配置                               |
| CLN2 | 清理无用旧依赖（`react-day-picker` 等）、运行 `make gen-index`、同步 `design.md` 定稿、全量回归验证                                                    | `AGENTS.md`、`design.md`、`package.json` |

## 验收

- `vendor/t3code/` 不再存在。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`、`pnpm build`、`pnpm build:storybook` 全部通过。
