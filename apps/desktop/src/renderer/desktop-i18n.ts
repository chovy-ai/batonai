import { defineMessages } from '@batonai/ui';

export const desktopMessages = defineMessages('desktop', {
  'zh-CN': {
    startingApp: '正在启动 BatonAI…',
    startupFailedTitle: 'BatonAI 启动失败',
    startupTask: '启动任务：{job}',
    startupDevtoolsHint: '错误详情和调用栈已输出到开发者工具控制台（视图 › 切换开发者工具）。',
    retry: '重试',
    shellPlaceholder: '新界面搭建中',
  },
  'en-US': {
    startingApp: 'Starting BatonAI…',
    startupFailedTitle: 'Failed to start BatonAI',
    startupTask: 'Startup task: {job}',
    startupDevtoolsHint:
      'Error details and stack trace have been logged to the Developer Tools console (View › Toggle Developer Tools).',
    retry: 'Retry',
    shellPlaceholder: 'The new interface is being built',
  },
});
