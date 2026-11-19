import { Spinner } from '@batonai/ui/components';
import { CircleCheck, CircleX, Clock, Square, TriangleAlert } from '@batonai/ui/icons';

export const runStatuses = {
  queued: {
    label: '排队中',
    detail: '当前排在第 2 位',
    actions: '取消',
    icon: Clock,
    color: 'text-muted-foreground',
  },
  running: {
    label: '运行中',
    detail: '准备构建环境 · 已运行 12 秒',
    actions: '停止',
    icon: null,
    color: 'text-muted-foreground',
  },
  waiting: {
    label: '等待你处理',
    detail: '请确认将构建产物发布到预览环境。',
    actions: '确认、补充信息、停止',
    icon: TriangleAlert,
    color: 'text-warning-foreground',
  },
  completed: {
    label: '已完成',
    detail: '14:32 完成 · 耗时 1 分 8 秒',
    actions: '查看结果、再次运行',
    icon: CircleCheck,
    color: 'text-success-foreground',
  },
  failed: {
    label: '失败',
    detail: '发布凭据缺少部署权限。',
    actions: '重试、查看详情',
    icon: CircleX,
    color: 'text-destructive',
  },
  stopped: {
    label: '已停止',
    detail: '已保留停止前的构建产物。',
    actions: '再次运行',
    icon: Square,
    color: 'text-muted-foreground',
  },
};

export type RunState = keyof typeof runStatuses;

export function RunStatus({ example }: { example: (typeof runStatuses)[RunState] }) {
  const { label, icon: Icon, color } = example;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${color}`}>
      {Icon ? <Icon size={12} aria-hidden="true" /> : <Spinner size="sm" />}
      {label}
    </span>
  );
}
