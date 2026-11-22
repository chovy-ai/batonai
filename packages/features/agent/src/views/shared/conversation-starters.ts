import type { ConversationStarter } from '../../agent/agent.interface';

export const defaultStarters: readonly ConversationStarter[] = [
  { label: '你能帮我做什么？', prompt: '你最擅长帮我做什么？请简要介绍。' },
  { label: '建议第一个任务', prompt: '建议三个适合分配给你的实用任务。' },
  { label: '推荐一个操作', prompt: '根据你对我的工作区的了解，推荐一个有用的初始操作。' },
];
