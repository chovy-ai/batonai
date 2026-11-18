import { type DaemonInfo, IDaemonClient, IDaemonStream, IDesktopBridge } from '@batonai/core';
import { InstantiationContext, useService } from '@batonai/ui';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createRendererServices } from './services';
import './style.css';

function App() {
  const daemon = useService(IDaemonClient);
  const stream = useService(IDaemonStream);
  const bridge = useService(IDesktopBridge);
  const [status, setStatus] = useState(stream.status);
  const [info, setInfo] = useState<DaemonInfo>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async (signal = controller.signal) => {
      const info = await daemon.getInfo(AbortSignal.any([controller.signal, signal]));
      if (!controller.signal.aborted) {
        setInfo(info);
        setError(undefined);
      }
    };
    const loadInfo = () =>
      void refresh().catch((error: unknown) => {
        if (!controller.signal.aborted)
          setError(error instanceof Error ? error.message : String(error));
      });
    const statuses = stream.onStatus((next) => {
      setStatus(next);
      if (next === 'connected') loadInfo();
    });
    const resync = stream.onResync(refresh);
    const unsubscribe = bridge.onNativeNavigation((destination) => {
      window.location.hash = destination;
    });
    if (stream.status === 'connected') loadInfo();
    stream.start();
    return () => {
      controller.abort();
      statuses.dispose();
      resync.dispose();
      unsubscribe();
    };
  }, [bridge, daemon, stream]);
  return (
    <main>
      <p>BatonAI · 开发环境</p>
      <h1>让一个主智能体，调度其余智能体。</h1>
      {status === 'disconnected' ? (
        <p role="status">Daemon 已断开，正在重连…</p>
      ) : error ? (
        <p role="alert">连接失败：{error}</p>
      ) : info ? (
        <section aria-label="Daemon 信息">
          <h2>Daemon 已连接</h2>
          <dl>
            <dt>版本</dt>
            <dd>{info.version}</dd>
            <dt>进程号</dt>
            <dd>{info.pid}</dd>
            <dt>启动时间</dt>
            <dd>{info.startedAt.toLocaleString()}</dd>
          </dl>
        </section>
      ) : (
        <p role="status">正在连接本地 daemon…</p>
      )}
    </main>
  );
}
const services = createRendererServices(window.desktopBridge);
const element = document.getElementById('root');
if (!element) throw new Error('Missing application root');
createRoot(element).render(
  <InstantiationContext instantiationService={services}>
    <App />
  </InstantiationContext>,
);
window.addEventListener('beforeunload', () => services.dispose(), { once: true });
if (import.meta.hot) import.meta.hot.dispose(() => services.dispose());
