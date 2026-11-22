// From the Tutti Agent GUI locale vendored by Chovy Multica at 6503e9f55.
// SPDX-License-Identifier: Apache-2.0
export const newConversationTips = [
  { label: '指定工作区', prompt: '让 Agent 知道在哪里读文件、运行命令和理解代码' },
  { label: '善用任务', prompt: '把需求、约束和验收标准写进任务，Agent 更容易按目标推进' },
  { label: '先梳理现状', prompt: '不确定怎么下手时，让 Agent 先总结当前状态、风险和下一步' },
  { label: '接力最近会话', prompt: '延续工作时让 Agent 先回顾最近进展、未完成任务和阻塞点' },
  { label: '引用其他 Agent 对话历史', prompt: '让上下文接力更完整，减少关键信息丢失' },
  { label: '控制执行权限', prompt: '需要稳妥时使用「请求批准」，确认可改文件后再切到更高权限' },
] as const;

export const newConversationPrompts = [
  {
    icon: 'github',
    label: '克隆 GitHub 仓库',
    prompt: '帮我克隆 GitHub 仓库 { 仓库地址 }，完成后告诉我仓库目录',
  },
  {
    icon: 'breakdown',
    label: '任务拆解',
    prompt: '使用 @任务管理 帮我拆解任务，任务主题 { 请输入 }',
  },
  {
    icon: 'review',
    label: '质量审查',
    prompt: '让 { @agent } 审查 { @agent 会话 } 的产物质量',
  },
  {
    icon: 'interaction',
    label: 'Agent 互动',
    prompt: '让 { @agent } 和 { @agent } 一起 { 做些什么 }，主题 { 请输入 }',
  },
] as const;
