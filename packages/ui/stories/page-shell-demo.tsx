import {
  AppShell,
  Banner,
  Button,
  IconRail,
  IconRailItem,
  PageHeader,
  TabBar,
  type TitleBarInset,
  Tooltip,
} from '@batonai/ui/components';
import {
  Bot,
  Inbox,
  ListChecks,
  MessageSquare,
  Plus,
  RefreshCw,
  Settings,
} from '@batonai/ui/icons';
import { useState } from 'react';

const widthPresets = [
  { id: 'wide', label: '宽屏 100%', width: '100%' },
  { id: 'narrow', label: '窄屏 390px', width: '390px' },
] as const;

const navMeta = {
  inbox: { title: '收件箱', icon: Inbox },
  tasks: { title: '任务', icon: ListChecks },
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
  const [activeNav, setActiveNav] = useState<NavKey>('tasks');
  const [banner, setBanner] = useState<BannerState>('offline');
  const [openTabs, setOpenTabs] = useState<readonly NavKey[]>(['inbox', 'tasks', 'chat']);

  function openTab(id: NavKey) {
    setOpenTabs((tabs) => (tabs.includes(id) ? tabs : [...tabs, id]));
    setActiveNav(id);
  }

  function closeTab(id: string) {
    const index = openTabs.indexOf(id as NavKey);
    const next = openTabs[index - 1] ?? openTabs[index + 1];
    setOpenTabs(openTabs.filter((tab) => tab !== id));
    if (id === activeNav && next) {
      setActiveNav(next);
    }
  }

  const currentNav = navMeta[activeNav];
  const CurrentIcon = currentNav.icon;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {widthPresets.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={preset === item.id ? 'selected' : 'outline'}
            onClick={() => setPreset(item.id)}
          >
            {item.label}
          </Button>
        ))}
        <Button
          size="sm"
          variant={inset === 'mac' ? 'selected' : 'outline'}
          onClick={() => setInset((previous) => (previous === 'mac' ? 'none' : 'mac'))}
        >
          切换 macOS 标题栏
        </Button>
        <Button
          size="sm"
          variant="outline"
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

      <div
        className="h-96 overflow-hidden rounded-xl border border-border"
        style={{ maxWidth: preset === 'narrow' ? '390px' : '100%' }}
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
                  onClick={() => openTab('settings')}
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
                    onClick={() => openTab(id)}
                  />
                );
              })}
            </IconRail>
          }
          tabBar={
            <TabBar
              tabs={openTabs.map((id) => {
                const { title, icon: Icon } = navMeta[id];
                return { id, title, icon: <Icon /> };
              })}
              activeId={activeNav}
              onSelect={(id) => openTab(id as NavKey)}
              onClose={closeTab}
              onCloseOthers={(id) => {
                setOpenTabs([id as NavKey]);
                setActiveNav(id as NavKey);
              }}
            />
          }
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
          <div className="baton-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
            <p className="text-label text-muted-foreground">
              窄屏下左侧入口仍然可见，顶部标签可横向滚动。
            </p>
          </div>
        </AppShell>
      </div>
    </div>
  );
}
