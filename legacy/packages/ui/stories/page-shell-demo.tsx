import { usePersistCallback } from '@batonai/ui';
import {
  AppShell,
  Banner,
  Button,
  IconRail,
  IconRailItem,
  PageHeader,
  ShellTopBar,
  type TitleBarInset,
  Tooltip,
} from '@batonai/ui/components';
import {
  Bot,
  Inbox,
  MessageSquare,
  Plus,
  RefreshCw,
  Settings,
  SquareCheck,
} from '@batonai/ui/icons';
import { useMemo, useState } from 'react';

const widthPresets = [
  { id: 'wide', label: '宽屏 100%', width: '100%' },
  { id: 'narrow', label: '窄屏 390px', width: '390px' },
] as const;

const navMeta = {
  inbox: { title: '收件箱', icon: Inbox },
  tasks: { title: '任务', icon: SquareCheck },
  chat: { title: '对话', icon: MessageSquare },
  agents: { title: '智能体', icon: Bot },
  settings: { title: '设置', icon: Settings },
} as const;

type NavKey = keyof typeof navMeta;
const entries = ['inbox', 'tasks', 'chat', 'agents'] as const;
type BannerState = 'none' | 'reconnecting' | 'offline' | 'warning' | 'readonly';

export function PageShellDemo() {
  const [preset, setPreset] = useState<'wide' | 'narrow'>('wide');
  const [inset, setInset] = useState<TitleBarInset>('mac');
  const [historyState, setHistoryState] = useState<{
    entries: readonly NavKey[];
    index: number;
  }>({ entries: ['chat', 'tasks'], index: 1 });
  const [banner, setBanner] = useState<BannerState>('offline');
  const activeNav = historyState.entries[historyState.index] ?? 'tasks';

  const navigate = usePersistCallback((id: NavKey) => {
    setHistoryState((current) => {
      if (current.entries[current.index] === id) {
        return current;
      }
      const next = [...current.entries.slice(0, current.index + 1), id];
      return { entries: next, index: next.length - 1 };
    });
  });
  const goBack = usePersistCallback(() => {
    setHistoryState((current) =>
      current.index > 0 ? { ...current, index: current.index - 1 } : current,
    );
  });
  const goForward = usePersistCallback(() => {
    setHistoryState((current) =>
      current.index < current.entries.length - 1
        ? { ...current, index: current.index + 1 }
        : current,
    );
  });
  const history = useMemo(
    () => ({
      canGoBack: historyState.index > 0,
      canGoForward: historyState.index < historyState.entries.length - 1,
      onBack: goBack,
      onForward: goForward,
    }),
    [historyState.entries.length, historyState.index],
  );

  const currentNav = navMeta[activeNav];
  const CurrentIcon = currentNav.icon;
  const { width } = widthPresets.find((item) => item.id === preset) ?? widthPresets[0];

  return (
    <section aria-labelledby="workbench-shell" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="workbench-shell" className="text-section font-medium">
          应用外框
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {widthPresets.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={preset === item.id ? 'selected' : 'ghost'}
              aria-pressed={preset === item.id}
              onClick={() => setPreset(item.id)}
            >
              {item.label}
            </Button>
          ))}
          <Button
            size="sm"
            variant={inset === 'mac' ? 'selected' : 'ghost'}
            aria-pressed={inset === 'mac'}
            onClick={() => setInset((previous) => (previous === 'mac' ? 'none' : 'mac'))}
          >
            切换 macOS 标题栏
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              setBanner((previous) =>
                previous === 'offline'
                  ? 'reconnecting'
                  : previous === 'reconnecting'
                    ? 'warning'
                    : previous === 'warning'
                      ? 'readonly'
                      : previous === 'readonly'
                        ? 'none'
                        : 'offline',
              )
            }
          >
            切换横幅状态
          </Button>
        </div>
      </div>

      <div
        className="isolate h-72 overflow-hidden rounded-lg border border-border"
        style={{ maxWidth: width }}
      >
        <AppShell
          height="container"
          contentElement="div"
          titleBarInset={inset}
          initialWidth={preset === 'narrow' ? 390 : 1200}
          rail={
            <IconRail
              footer={
                <IconRailItem
                  label="设置"
                  icon={<Settings />}
                  active={activeNav === 'settings'}
                  onClick={() => navigate('settings')}
                />
              }
            >
              {entries.map((id) => {
                const { title, icon: Icon } = navMeta[id];
                return (
                  <IconRailItem
                    key={id}
                    label={title}
                    icon={<Icon />}
                    unreadCount={id === 'inbox' ? 3 : undefined}
                    attention={id === 'agents'}
                    active={activeNav === id}
                    onClick={() => navigate(id)}
                  />
                );
              })}
            </IconRail>
          }
          topBar={<ShellTopBar history={history} />}
        >
          <PageHeader
            title={currentNav.title}
            icon={<CurrentIcon />}
            actions={
              <Tooltip content="创建任务">
                <Button size="icon-sm" variant="ghost" aria-label="创建任务">
                  <Plus aria-hidden="true" />
                </Button>
              </Tooltip>
            }
          />
          {banner === 'reconnecting' && (
            <Banner variant="info" loading title="正在重新连接本地服务…" />
          )}
          {banner === 'offline' && (
            <Banner
              variant="destructive"
              title="无法连接本地服务"
              description="检查它是否已启动，然后重试。"
              action={
                <Button size="xs" variant="outline" onClick={() => setBanner('reconnecting')}>
                  <RefreshCw aria-hidden="true" />
                  重新连接
                </Button>
              }
            />
          )}
          {banner === 'warning' && (
            <Banner
              variant="warning"
              title="本地服务版本较旧"
              description="建议重启应用以升级到最新版本。"
              onDismiss={() => setBanner('none')}
            />
          )}
          {banner === 'readonly' && (
            <Banner
              variant="neutral"
              title="当前页面为只读模式"
              description="如需编辑请联系工作区管理员。"
            />
          )}
          <div className="flex-1 bg-card" />
        </AppShell>
      </div>
    </section>
  );
}
