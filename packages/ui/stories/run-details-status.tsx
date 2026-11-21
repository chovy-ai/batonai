import type { RunStatusValue } from '@batonai/ui/components';

export const runStatuses: Record<
  RunStatusValue,
  { status: RunStatusValue; detail: string; actions: string }
> = {
  queued: {
    status: 'queued',
    detail: '当前排在第 2 位',
    actions: '取消',
  },
  running: {
    status: 'running',
    detail: '准备构建环境 · 已运行 12 秒',
    actions: '停止',
  },
  pending: {
    status: 'pending',
    detail: '请确认将构建产物发布到预览环境。',
    actions: '确认、补充信息、停止',
  },
  completed: {
    status: 'completed',
    detail: '14:32 完成 · 耗时 1 分 8 秒',
    actions: '查看结果、再次运行',
  },
  failed: {
    status: 'failed',
    detail: '发布凭据缺少部署权限。请检查权限配置后重试。',
    actions: '重试、查看详情',
  },
  interrupted: {
    status: 'interrupted',
    detail: '已保留停止前的构建产物。',
    actions: '再次运行',
  },
};
