import { IDaemonInfoService, IDaemonStreamService } from '@batonai/core';
import { useService } from '@batonai/ui';
import {
  Badge,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Spinner,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';

/** Shows the local service connection. The stream reconnects on its own, so there is no manual retry. */
export const DaemonStatus = observer(function DaemonStatus() {
  const { status } = useService(IDaemonStreamService).model;
  const { info, error } = useService(IDaemonInfoService).model;
  const reconnecting = status === 'disconnected';

  return (
    <section aria-labelledby="daemon-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="daemon-title">本地服务</h2>
          </CardTitle>
          <CardAction role="status">
            {!reconnecting && (info || error) && (
              <Badge variant={info && !error ? 'success' : 'destructive'}>
                {info && !error ? '已连接' : '连接失败'}
              </Badge>
            )}
          </CardAction>
        </CardHeader>
        <CardContent>
          {reconnecting ? (
            <p className="flex items-center gap-2 text-muted-foreground" role="status">
              <Spinner />
              正在重新连接…
            </p>
          ) : error ? (
            <p className="break-words text-sm text-destructive" role="alert">
              无法连接本地服务：{error}
            </p>
          ) : info ? (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted-foreground">版本</dt>
              <dd className="break-words">{info.version}</dd>
              <dt className="text-muted-foreground">进程号</dt>
              <dd>{info.pid}</dd>
              <dt className="text-muted-foreground">启动时间</dt>
              <dd>
                <time dateTime={info.startedAt.toISOString()}>
                  {info.startedAt.toLocaleString()}
                </time>
              </dd>
            </dl>
          ) : (
            <p className="flex items-center gap-2 text-muted-foreground" role="status">
              <Spinner />
              连接中…
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
});
