import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  AlertDescription,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Spinner,
} from '@batonai/ui/components';
import { Brain, Play, RefreshCw, Settings } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { IMemoryService } from '../memory/memory.interface';
import { MemoryDreamingPanel } from './memory-dreaming-panel';
import { MemoryFileTree } from './memory-file-tree';
import { MemoryFileViewer } from './memory-file-viewer';
import { memoryMessages } from './memory-i18n';
import { MemorySettingsDialog } from './memory-settings-dialog';
import { MemoryStoreList } from './memory-store-list';

export const MemoryPage = observer(function MemoryPage() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    void memory.load();
  }, [memory]);

  const handleRefresh = usePersistCallback(() => {
    void memory.refresh();
  });

  const handleRunAll = usePersistCallback(() => {
    void memory.runDreaming(true);
  });

  const handleOpenSettings = usePersistCallback(() => {
    setSettingsOpen(true);
  });

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Brain className="size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold">{t('pageTitle')}</h1>
            <p className="truncate text-xs text-muted-foreground">{t('pageSubtitle')}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            disabled={memory.model.loadingStores}
            onClick={handleRefresh}
          >
            <RefreshCw className="size-3.5" />
            <span>{t('refresh')}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={memory.model.runningDreaming || memory.model.stores.length === 0}
            onClick={handleRunAll}
          >
            <Play className="size-3.5" />
            <span>{t('runDreamingAll')}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleOpenSettings}>
            <Settings className="size-3.5" />
            <span>{t('settings')}</span>
          </Button>
        </div>
      </header>

      {memory.model.error ? (
        <div className="shrink-0 px-5 pt-3">
          <Alert variant="error">
            <AlertDescription>{memory.model.error}</AlertDescription>
          </Alert>
        </div>
      ) : null}

      {memory.model.lastQueuedStores !== undefined ? (
        <div className="shrink-0 px-5 pt-3">
          <Alert variant="info">
            <AlertDescription>
              {t('queuedNotice', { count: memory.model.lastQueuedStores })}
            </AlertDescription>
          </Alert>
        </div>
      ) : null}

      {memory.model.loadingStores && memory.model.stores.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Spinner className="size-6 text-muted-foreground" />
        </div>
      ) : memory.model.stores.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Brain className="size-5" />
              </EmptyMedia>
              <EmptyTitle>{t('emptyStoresTitle')}</EmptyTitle>
              <EmptyDescription>{t('emptyStoresDescription')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-64 shrink-0 border-r border-border">
            <MemoryStoreList />
          </aside>
          <aside className="flex w-64 shrink-0 flex-col border-r border-border">
            <div className="shrink-0 border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground">
              {t('filesHeading')}
            </div>
            <div className="min-h-0 flex-1">
              <MemoryFileTree />
            </div>
            <MemoryDreamingPanel />
          </aside>
          <main className="min-h-0 min-w-0 flex-1">
            <MemoryFileViewer />
          </main>
        </div>
      )}

      <MemorySettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
});
