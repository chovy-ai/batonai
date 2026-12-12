# 二-3：侧栏、时间线与 Composer

> 对应方案 §7「二-3a 侧栏」「二-3b 时间线」「二-3c Composer」。前置：二-2。

## 波次任务卡

| 波次 | 卡号    | 内容                                                                                               | 输出包                                                                                   |
| ---- | ------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 2-3a | CL1–CL3 | `IConversationListService`、行状态推导、项目分组/置顶/草稿/运行中/已归档分区与搜索、侧栏展示与视图 | `packages/features/conversation-list`、`packages/ui/src/components/conversation-sidebar` |
| 2-3b | TL1–TL3 | 重建 `ISessionBaseService`、时间线行投影、历史分页、回合导航小地图、会话内查找、跟随滚动           | `packages/session-base`、`packages/ui/src/components/timeline`                           |
| 2-3c | CP1–CP3 | 引入 Tiptap 编辑器与扩展、草稿与附件/粘贴折叠状态、`@` 目录提及与 `/` 技能菜单、Composer 视图      | `packages/ui/src/components/composer`、`packages/session-base`                           |

## 验收

- 所有逻辑先写单测（行状态推导、分区、投影、队列/草稿状态）。
- 展示组件全部位于 `packages/ui` 并带单测与 Storybook。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 通过。
