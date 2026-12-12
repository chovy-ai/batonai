import { Alert, Button, Tabs, toast } from '@batonai/ui/components';
import { useRef, useState } from 'react';

function LoadFailureExample() {
  const [loaded, setLoaded] = useState(false);
  const result = useRef<HTMLParagraphElement>(null);

  const retry = () => {
    setLoaded(true);
    result.current?.focus();
  };

  return (
    <>
      <p ref={result} role="status" tabIndex={-1} className={loaded ? 'py-3 text-body' : 'sr-only'}>
        {loaded && '构建产物已写入 dist/'}
      </p>
      {!loaded && (
        <Alert
          variant="destructive"
          title="无法加载构建日志"
          action={
            <Button size="sm" variant="outline" onClick={retry}>
              重试
            </Button>
          }
        >
          读取日志超时。
        </Alert>
      )}
    </>
  );
}

const feedbackStates = [
  {
    label: '信息',
    inline: <Alert title="运行日志保留 30 天" />,
    type: 'info',
    trigger: '模拟运行排队',
    title: '运行已加入队列',
    description: '有空闲执行位时会自动开始。',
  },
  {
    label: '成功',
    inline: <Alert variant="success" title="目标环境验证通过" />,
    type: 'success',
    trigger: '模拟后台导出完成',
    title: '后台导出已完成',
    description: undefined,
  },
  {
    label: '警告',
    inline: (
      <Alert variant="warning" title="构建产物将在 7 天后过期">
        请在到期前下载需要保留的文件。
      </Alert>
    ),
    type: 'warning',
    trigger: '模拟部分成功',
    title: '部分成员未能邀请',
    description: '已发送 3 封邀请，2 个地址发送失败。',
  },
  {
    label: '错误',
    inline: <LoadFailureExample />,
    type: 'error',
    trigger: '模拟邀请失败',
    title: '未能发送邀请',
    description: '该邮箱已加入其他工作区。',
  },
] as const;

export function FeedbackStateMatrix() {
  const notification = useRef<ReturnType<typeof toast.info>>(undefined);

  return (
    <Tabs
      label="反馈严重程度"
      defaultValue="info"
      keepMounted
      items={feedbackStates.map(({ label, inline, type, trigger, title, description }) => ({
        value: type,
        label,
        content: (
          <div className="grid max-w-3xl items-center justify-items-start gap-2 @min-[42rem]:grid-cols-[minmax(0,1fr)_auto]">
            <div className="w-full min-w-0">{inline}</div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (notification.current !== undefined) {
                  toast.dismiss(notification.current);
                }
                notification.current = toast[type](title, { description });
              }}
            >
              {trigger}
            </Button>
          </div>
        ),
      }))}
    />
  );
}
