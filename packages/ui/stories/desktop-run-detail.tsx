import { Badge, Breadcrumb, Button, Collapsible, ScrollArea } from '@batonai/ui/components';
import { ChevronLeft } from '@batonai/ui/icons';
import type { Ref } from 'react';

export function DesktopRunDetail({
  run,
  backButton,
  listHref,
  onBack,
}: {
  run: { name: string; branch: string; duration: string };
  backButton: Ref<HTMLButtonElement>;
  listHref?: string;
  onBack?: () => void;
}) {
  return (
    <ScrollArea label="运行详情">
      <div className="grid min-w-0 gap-3 p-3 pr-4">
        {onBack && (
          <div>
            <Button ref={backButton} size="sm" variant="ghost" onClick={onBack}>
              <ChevronLeft aria-hidden="true" />
              返回运行列表
            </Button>
          </div>
        )}
        <Breadcrumb
          items={listHref ? [{ href: listHref, label: '全部运行' }] : []}
          current={run.name}
        />
        <dl className="grid gap-2 text-label">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <dt className="text-muted-foreground">分支</dt>
            <dd className="min-w-0 break-all">{run.branch}</dd>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <dt className="text-muted-foreground">耗时</dt>
            <dd>{run.duration}</dd>
          </div>
        </dl>
        <Collapsible title="执行记录" summary={<Badge variant="success">成功</Badge>}>
          <ol className="grid list-inside list-decimal gap-2 text-caption">
            <li>读取工作区配置</li>
            <li>检出 {run.branch}</li>
            <li>校验依赖</li>
            <li>执行「{run.name}」</li>
            <li>写入运行结果</li>
          </ol>
        </Collapsible>
      </div>
    </ScrollArea>
  );
}
