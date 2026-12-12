# 二-4：消息正文、工具活动、发送队列与模型选择

> 对应方案 §7「二-4a 至 二-4d」。前置：二-3。

## 波次任务卡

| 波次 | 卡号      | 内容                                                                                                | 输出包                                                                                                         |
| ---- | --------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 2-4a | MSG1–MSG2 | Markdown 渲染（代码块复制、GFM 表格、外链与文件链接）、用户与助手消息行、图片放大预览、引用摘录     | `packages/ui/src/components/markdown`、`packages/ui/src/components/message`、`packages/session-base/src/views` |
| 2-4b | WRK1–WRK2 | 工作活动分组行、推理折叠块、命令输出面板、文件改动行内 diff、`TodoWrite` 待办解析、子智能体行与面板 | `packages/ui/src/components/work-activity`、`packages/session-base/src/views`                                  |
| 2-4c | SND1–SND2 | 主次动作解析（发送/排队/插话/停止）、队列列表（暂停/恢复/编辑/重排/删除/立即发送）                  | `packages/session-base`、`packages/ui/src/components/composer`                                                 |
| 2-4d | MDL1–MDL2 | `IConversationService` Provider/模型/推理强度/服务层级/权限模式选择与搜索面板                       | `packages/features/conversation`、`packages/ui/src/components/model-picker`                                    |

## 验收

- 覆盖全部 `ItemKind`（`assistant_text`、`reasoning`、`command`、`file_change`、`tool_call`、`image`、`compaction`、`background_task`、`delegation`、`error`）。
- 队列六个操作与模型选择器全链路通过单元测试与静态检查。
