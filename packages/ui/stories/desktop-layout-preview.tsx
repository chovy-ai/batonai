import { usePersistCallback } from '@batonai/ui';
import {
  AppShell,
  Button,
  IconRail,
  IconRailItem,
  PageHeader,
  Popover,
  ScrollArea,
  TabBar,
  type TabBarTab,
  type TitleBarInset,
} from '@batonai/ui/components';
import { FileText, Folder, ListChecks, Settings } from '@batonai/ui/icons';
import { useId, useState } from 'react';
import { artifacts, type DesktopRun, runs } from './desktop-layout-data';
import { DesktopLayoutScenario } from './desktop-layout-scenario';
import { DesktopRunDetail } from './desktop-run-detail';

interface LayoutTab extends TabBarTab {
  run?: DesktopRun;
}

const runsTab = { id: 'runs', title: '运行', icon: <ListChecks /> };
const artifactsTab = { id: 'artifacts', title: '构建产物', icon: <Folder /> };
const settingsTab = { id: 'settings', title: '设置', icon: <Settings /> };
const initialTabs: readonly LayoutTab[] = [
  runsTab,
  ...runs.slice(0, 4).map((run, index) => ({
    id: `run-${index}`,
    title: run.name,
    icon: <FileText />,
    run,
  })),
];

export function DesktopLayoutPreview() {
  const panelId = useId();
  const [tabs, setTabs] = useState(initialTabs);
  const [active, setActive] = useState<LayoutTab>(runsTab);
  const [inset, setInset] = useState<TitleBarInset>('mac');
  const openEntry = usePersistCallback((entry: LayoutTab) => {
    setTabs((current) => (current.includes(entry) ? current : [...current, entry]));
    setActive(entry);
  });
  const openRuns = usePersistCallback(() => openEntry(runsTab));
  const openArtifacts = usePersistCallback(() => openEntry(artifactsTab));
  const openSettings = usePersistCallback(() => openEntry(settingsTab));
  const toggleInset = usePersistCallback(() =>
    setInset((current) => (current === 'mac' ? 'none' : 'mac')),
  );
  const select = usePersistCallback((id: string) => {
    const tab = tabs.find((item) => item.id === id);
    if (tab) {
      setActive(tab);
    }
  });
  const close = usePersistCallback((id: string) => {
    const index = tabs.findIndex((tab) => tab.id === id);
    const neighbor = tabs[index - 1] ?? tabs[index + 1];
    if (index < 0 || !neighbor) {
      return;
    }
    setTabs(tabs.filter((tab) => tab.id !== id));
    if (id === active.id) {
      setActive(neighbor);
    }
  });
  const closeOthers = usePersistCallback((id: string) => {
    const tab = tabs.find((item) => item.id === id);
    if (tab) {
      setTabs([tab]);
      setActive(tab);
    }
  });

  return (
    <div className="isolate h-96 min-w-0 overflow-hidden">
      <AppShell
        height="container"
        contentElement="div"
        titleBarInset={inset}
        rail={
          <IconRail
            footer={
              <IconRailItem
                label={settingsTab.title}
                icon={settingsTab.icon}
                active={active === settingsTab}
                onClick={openSettings}
              />
            }
          >
            <IconRailItem
              label={runsTab.title}
              icon={runsTab.icon}
              active={active === runsTab || Boolean(active.run)}
              onClick={openRuns}
            />
            <IconRailItem
              label={artifactsTab.title}
              icon={artifactsTab.icon}
              active={active === artifactsTab}
              onClick={openArtifacts}
            />
          </IconRail>
        }
        tabBar={
          <TabBar
            tabs={tabs}
            activeId={active.id}
            panelId={panelId}
            onSelect={select}
            onClose={close}
            onCloseOthers={closeOthers}
          />
        }
      >
        <div
          id={panelId}
          role="tabpanel"
          aria-label={active.title}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {tabs.includes(runsTab) && (
            <div hidden={active !== runsTab} className="min-h-0 flex-1">
              <DesktopLayoutScenario />
            </div>
          )}
          {active.run && <DesktopRunDetail key={active.id} run={active.run} />}
          {active === artifactsTab && (
            <>
              <PageHeader title={artifactsTab.title} />
              <ScrollArea label={artifactsTab.title}>
                <ul className="divide-y divide-border px-(--baton-page-padding-x) text-label">
                  {artifacts.map((name) => (
                    <li key={name} className="py-2">
                      {name}
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            </>
          )}
          {active === settingsTab && (
            <>
              <PageHeader title={settingsTab.title} />
              <div className="px-(--baton-page-padding-x) py-3">
                <Popover
                  label="窗口标题栏"
                  trigger={
                    <Button variant="outline" size="sm">
                      窗口标题栏
                    </Button>
                  }
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={inset === 'mac'}
                    onClick={toggleInset}
                  >
                    为 macOS 窗口按钮留出空间
                  </Button>
                </Popover>
              </div>
            </>
          )}
        </div>
      </AppShell>
    </div>
  );
}
