import type { DaemonInfo, IDaemonClient } from '@batonai/core';
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Spinner,
} from '@batonai/ui/components';
import { RefreshCw } from '@batonai/ui/icons';
import { useEffect, useState } from 'react';

type Connection =
  | { status: 'loading' }
  | { status: 'ready'; info: DaemonInfo }
  | { status: 'error'; message: string };

export function DaemonStatus({ daemon }: { daemon: IDaemonClient }) {
  const [connection, setConnection] = useState<Connection>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void daemon.getInfo(controller.signal).then(
      (info) => {
        if (!controller.signal.aborted) setConnection({ status: 'ready', info });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setConnection({
            status: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      },
    );
    return () => controller.abort();
  }, [daemon, attempt]);

  function retry() {
    setConnection({ status: 'loading' });
    setAttempt((value) => value + 1);
  }

  return (
    <section aria-labelledby="daemon-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="daemon-title">本地服务</h2>
          </CardTitle>
          <CardAction role="status">
            {connection.status !== 'loading' && (
              <Badge variant={connection.status === 'ready' ? 'success' : 'destructive'}>
                {connection.status === 'ready' ? '已连接' : '连接失败'}
              </Badge>
            )}
          </CardAction>
        </CardHeader>
        <CardContent>
          {connection.status === 'loading' ? (
            <p className="flex items-center gap-2 text-muted-foreground" role="status">
              <Spinner />
              正在连接本地 daemon…
            </p>
          ) : connection.status === 'error' ? (
            <div className="space-y-3">
              <p className="break-words text-sm text-destructive" role="alert">
                {connection.message}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={retry}>
                <RefreshCw aria-hidden="true" />
                重试
              </Button>
            </div>
          ) : (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted-foreground">版本</dt>
              <dd className="break-words">{connection.info.version}</dd>
              <dt className="text-muted-foreground">进程号</dt>
              <dd>{connection.info.pid}</dd>
              <dt className="text-muted-foreground">启动时间</dt>
              <dd>
                <time dateTime={connection.info.startedAt.toISOString()}>
                  {connection.info.startedAt.toLocaleString()}
                </time>
              </dd>
            </dl>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
