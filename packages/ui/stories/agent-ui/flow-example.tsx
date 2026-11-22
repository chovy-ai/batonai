import { usePersistCallback } from '@batonai/ui';
import { Button, FlowShell } from '@batonai/ui/components';
import { memo, useState } from 'react';

export const flowSteps = ['选择 Provider', '配置', '完成'];
const headings = ['这个智能体在哪里运行？', '配置智能体', '智能体已就绪'];

export const FlowExample = memo(function FlowExample() {
  const [current, setCurrent] = useState(0);
  const reset = usePersistCallback(() => setCurrent(0));
  const next = usePersistCallback(() => setCurrent((step) => (step + 1) % flowSteps.length));
  return (
    <div className="h-96 overflow-hidden rounded-xl border border-border">
      <FlowShell
        title="创建智能体"
        current={current}
        steps={flowSteps}
        onClose={reset}
        actions={
          <>
            <Button variant="outline" onClick={reset}>
              取消
            </Button>
            <Button onClick={next}>{current === 2 ? '返回智能体列表' : '下一步'}</Button>
          </>
        }
      >
        <h2 className="text-heading font-semibold">{headings[current]}</h2>
      </FlowShell>
    </div>
  );
});
