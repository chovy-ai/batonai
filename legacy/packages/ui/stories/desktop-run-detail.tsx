import { Badge, Button, Collapsible, PageHeader, ScrollArea } from '@batonai/ui/components';
import { ChevronLeft } from '@batonai/ui/icons';

export function DesktopRunDetail({
  run,
  listHref,
  onBack,
}: {
  run: { name: string; branch: string; duration: string };
  listHref?: string;
  onBack?: () => void;
}) {
  return (
    <div data-run-detail="" className="flex h-full min-w-0 flex-col bg-card text-card-foreground">
      <PageHeader
        variant="detail"
        breadcrumbs={listHref ? [{ href: listHref, label: '全部运行' }] : []}
        title={run.name}
        leading={
          onBack && (
            <Button data-run-back="" size="sm" variant="ghost" onClick={onBack}>
              <ChevronLeft aria-hidden="true" />
              返回运行列表
            </Button>
          )
        }
      />
      <ScrollArea label="运行详情">
        <div className="grid min-w-0 gap-3 px-(--baton-page-padding-x) py-3">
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
    </div>
  );
}
