import {
  Button,
  CommandDialog,
  type CommandOption,
  Kbd,
  TooltipProvider,
} from '@batonai/ui/components';
import { Search } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { CatalogPanel } from './catalog-layout';
import { ComponentWorkbench } from './component-workbench';
import { DetailAndSettingsDemo } from './detail-and-settings-demo';
import { PageShellDemo } from './page-shell-demo';
import { VirtualListDemo } from './virtual-list-demo';

const meta = {
  title: 'Components/Page Compositions',
  tags: ['catalog'],
  // The embedded app preview adds a main landmark inside the catalog page main.
  parameters: { a11y: { test: 'todo' } },
} satisfies Meta;
export default meta;

const paletteOptions: readonly CommandOption[] = [
  { value: 'new-task', label: '创建任务', group: '常用操作', shortcut: 'N' },
  { value: 'go-inbox', label: '前往收件箱', group: '导航' },
  { value: 'go-settings', label: '打开设置', group: '导航', keywords: ['preferences'] },
];

function CommandPaletteControls({ onAction }: { onAction: (label: string) => void }) {
  const [remoteMode, setRemoteMode] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<number>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleSearchChange = (next: string) => {
    setQuery(next);
    if (!remoteMode) {
      return;
    }
    window.clearTimeout(timerRef.current);
    setLoading(true);
    timerRef.current = window.setTimeout(() => setLoading(false), 450);
  };

  const visibleOptions = remoteMode
    ? paletteOptions.filter((option) => option.label.includes(query.trim()))
    : paletteOptions;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <CommandDialog
        options={visibleOptions}
        searchValue={remoteMode ? query : undefined}
        onSearchChange={remoteMode ? handleSearchChange : undefined}
        shouldFilter={!remoteMode}
        loading={remoteMode && loading}
        loadingText="正在搜索远程结果…"
        onSelect={(value) => {
          const picked = paletteOptions.find((option) => option.value === value);
          if (picked) {
            onAction(`执行命令「${picked.label}」`);
          }
        }}
        trigger={
          <Button variant="outline" size="sm">
            <Search aria-hidden="true" />
            打开命令面板 <Kbd keys={['Mod', 'K']} />
          </Button>
        }
      />
      <Button
        size="sm"
        variant={remoteMode ? 'selected' : 'outline'}
        aria-pressed={remoteMode}
        onClick={() => {
          setRemoteMode((previous) => !previous);
          setQuery('');
          setLoading(false);
        }}
      >
        远程搜索模式
      </Button>
    </div>
  );
}

function PageCompositionsWorkbench() {
  const [status, setStatus] = useState('');
  const [revision, setRevision] = useState(0);

  return (
    <TooltipProvider>
      <ComponentWorkbench
        title="页面骨架与共享组合"
        status={status}
        onReset={() => {
          setStatus('');
          setRevision((value) => value + 1);
        }}
        preview={
          <div key={revision} className="grid gap-3">
            <CommandPaletteControls onAction={setStatus} />
            <PageShellDemo />
          </div>
        }
        matrix={<DetailAndSettingsDemo key={revision} />}
        scenario={<VirtualListDemo key={revision} />}
      >
        <CatalogPanel title="边界说明">
          <div className="catalog-panel-body text-label text-muted-foreground">
            本页展示纯展示与交互骨架：AppShell / IconRail /
            TabBar、Banner、SelectionBar、DetailLayout / PropertyList / PropertyRow、SettingsSection
            / SettingsRow、CommandDialog 与
            VirtualList。路由、持久化、防抖与业务请求均由上层页面传入。
          </div>
        </CatalogPanel>
      </ComponentWorkbench>
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <PageCompositionsWorkbench /> };
