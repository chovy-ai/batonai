import { Button } from '@batonai/ui/components';
import { memo } from 'react';

interface StartupErrorProps {
  readonly job: string;
  readonly message: string;
  readonly onRetry: () => void;
}

export const StartupError = memo(function StartupError({
  job,
  message,
  onRetry,
}: StartupErrorProps) {
  return (
    <section className="flex flex-col items-start gap-3 break-words" role="alert">
      <h2 className="text-lg font-semibold">BatonAI 启动失败</h2>
      <p className="text-sm">启动任务：{job}</p>
      <p className="text-sm text-destructive">{message}</p>
      <p className="text-sm text-muted-foreground">
        错误详情和调用栈已输出到开发者工具的控制台（View › Toggle Developer Tools）。
      </p>
      <Button onClick={onRetry}>重试</Button>
    </section>
  );
});
