# 二-5：审批问答、详情面板与会话页组装

> 对应方案 §7「二-5 收尾」。前置：二-4。

## 波次任务卡

| 卡号 | 内容                                                                                                         | 输出包                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| INT1 | 审批卡片（单次允许/本会话允许/拒绝）与多题问答卡片（单选/多选/自由输入/密钥输入）                            | `packages/ui/src/components/interaction`、`packages/session-base/src/views`         |
| DET1 | 会话详情面板（工作目录、子任务、用量与上下文窗口、资源与改动列表，内嵌/弹出自适应）                          | `packages/ui/src/components/conversation-details`、`packages/features/conversation` |
| ASM1 | 会话页完整组装（头部面包屑与改名/分叉/压缩菜单、时间线、Composer、详情面板、右侧子任务面板、渲染进程总装配） | `packages/features/conversation`、`apps/desktop/src/renderer`                       |

## 验收

- 渲染进程完整装配测试（`services.test.ts`）与 `electron-vite build` 通过。
- 全仓 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries`、`pnpm build:storybook` 通过。
