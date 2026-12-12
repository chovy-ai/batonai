# 二-2：应用外框与路由

> 对应方案 §6.5、§7「二-2 外框」。前置：二-1。

## 卡片清单

| 卡号 | 标题                                                                 | 难度     | 输出                                                                                                                               |
| ---- | -------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| S1   | `IShellService`、model 与持久化                                      | 机械     | `apps/desktop/src/renderer/shell/shell.interface.ts`、`impl/shell-model.ts`、`impl/shell-service.ts`、`impl/shell-service.test.ts` |
| S2   | 外框展示组件（顶栏、右侧面板框、命令面板空壳）                       | 机械     | `packages/ui/src/components/workspace-layout/`（含单测与 story）                                                                   |
| S3   | 渲染进程外框路由组装（`/`、`/c/:conversationId`、`/draft/:draftId`） | 需要判断 | `apps/desktop/src/renderer/shell/views/`、`services.ts`、`startup/render-app.tsx`                                                  |

## 验收

- 侧栏默认 256px（最小 208px），可拖拽、可收起，`< 768px` 转抽屉。
- 会话列头部高 52px，右侧面板默认 540px（最小 360px，可拖拽/最大化，`< 980px` 转抽屉），子任务 tab 可接入内容，diff/文件/预览/终端为空壳占位。
- `⌘K` 打开命令面板空壳。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm test:boundaries` 通过。
