import { IDaemonInfoService, IDaemonStreamService, IDesktopBridgeService } from '@batonai/core';
import { InstantiationContext, useService } from '@batonai/ui';
import { configure } from 'mobx';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { createRendererServices } from './services';
import './style.css';

const App = observer(function App() {
  const stream = useService(IDaemonStreamService);
  const bridge = useService(IDesktopBridgeService);
  const { info, error } = useService(IDaemonInfoService).model;
  const { status } = stream.model;
  useEffect(() => {
    const unsubscribe = bridge.onNativeNavigation((destination) => {
      window.location.hash = destination;
    });
    stream.start();
    return unsubscribe;
  }, [bridge, stream]);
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
});
configure({ enforceActions: 'always' });
const services = createRendererServices(window.desktopBridge);
const element = document.getElementById('root');
if (!element) {
  throw new Error('Missing application root');
}
createRoot(element).render(
  <InstantiationContext instantiationService={services}>
    <App />
  </InstantiationContext>,
);
window.addEventListener('beforeunload', () => services.dispose(), { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(() => services.dispose());
}
