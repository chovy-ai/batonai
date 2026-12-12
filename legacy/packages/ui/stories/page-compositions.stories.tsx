import {
  Button,
  CommandDialog,
  type CommandOption,
  Kbd,
  TooltipProvider,
} from '@batonai/ui/components';
import { RotateCcw, Search } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { CatalogPage } from './catalog-layout';
import { DetailAndSettingsDemo } from './detail-and-settings-demo';
import { PageShellDemo } from './page-shell-demo';
import { VirtualListDemo } from './virtual-list-demo';

const meta = {
  title: 'Components/Page Compositions',
  tags: ['catalog'],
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
          <Button variant="secondary" size="sm">
            <Search aria-hidden="true" />
            打开命令面板 <Kbd keys={['Mod', 'K']} />
          </Button>
        }
      />
      <Button
        size="sm"
        variant={remoteMode ? 'selected' : 'ghost'}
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
      <CatalogPage
        title="页面骨架与共享组合"
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStatus('');
              setRevision((value) => value + 1);
            }}
          >
            <RotateCcw aria-hidden="true" />
            重置样例
          </Button>
        }
      >
        <PageShellDemo key={`shell-${revision}`} />
        <section
          aria-labelledby="workbench-command"
          className="grid min-w-0 gap-2 border-t border-divider pt-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="workbench-command" className="text-section font-medium">
              命令面板
            </h2>
            <CommandPaletteControls key={revision} onAction={setStatus} />
          </div>
          <p role="status" className={status ? 'text-label text-muted-foreground' : 'sr-only'}>
            {status}
          </p>
        </section>
        <DetailAndSettingsDemo key={`details-${revision}`} />
        <section
          aria-labelledby="workbench-tasks"
          className="grid min-w-0 gap-3 border-t border-divider pt-4"
        >
          <h2
            id="workbench-tasks"
            tabIndex={-1}
            className="scroll-mt-(--baton-page-header-height) text-section font-medium"
          >
            任务列表
          </h2>
          <VirtualListDemo key={revision} />
        </section>
      </CatalogPage>
    </TooltipProvider>
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <PageCompositionsWorkbench /> };
