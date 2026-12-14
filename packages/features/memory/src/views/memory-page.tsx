import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Spinner,
} from '@batonai/ui/components';
import { Brain, Plus, RefreshCw, Trash2 } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { IMemoryService } from '../memory/contract/memory.interface';
import { MemoryFileTree } from './memory-file-tree';
import { MemoryFileViewer } from './memory-file-viewer';
import { memoryMessages } from './memory-i18n';
import { MemoryStoreList } from './memory-store-list';

export const MemoryPage = observer(function MemoryPage() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);
  const [creating, setCreating] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  useEffect(() => {
    void memory.load();
  }, [memory]);

  const handleRefresh = usePersistCallback(() => {
    void memory.refresh();
  });

  const handleStartCreate = usePersistCallback(() => {
    setCreating(true);
  });

  const handleFinishCreate = usePersistCallback(() => {
    setCreating(false);
  });

  const handleOpenClear = usePersistCallback(() => {
    setConfirmClearOpen(true);
  });

  const handleConfirmClear = usePersistCallback(() => {
    setConfirmClearOpen(false);
    void memory.clearMemory();
  });

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 px-5 py-3">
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
            disabled={memory.model.loadingAgents}
            onClick={handleRefresh}
          >
            <RefreshCw className="size-3.5" />
            <span>{t('refresh')}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!memory.model.selectedAgentId || memory.model.mutating}
            onClick={handleStartCreate}
          >
            <Plus className="size-3.5" />
            <span>{t('newEntry')}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={
              !memory.model.selectedAgentId ||
              memory.model.entries.length === 0 ||
              memory.model.mutating
            }
            onClick={handleOpenClear}
          >
            <Trash2 className="size-3.5" />
            <span>{t('clearAll')}</span>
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

      {memory.model.loadingAgents && memory.model.agents.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Spinner className="size-6 text-muted-foreground" />
        </div>
      ) : memory.model.agents.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Brain className="size-5" />
              </EmptyMedia>
              <EmptyTitle>{t('emptyAgentsTitle')}</EmptyTitle>
              <EmptyDescription>{t('emptyAgentsDescription')}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-56 shrink-0 border-r border-border/60">
            <MemoryStoreList />
          </aside>
          <aside className="flex w-64 shrink-0 flex-col border-r border-border/60">
            <MemoryFileTree />
          </aside>
          <main className="min-h-0 min-w-0 flex-1">
            <MemoryFileViewer creating={creating} onFinishCreate={handleFinishCreate} />
          </main>
        </div>
      )}

      <AlertDialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('clearConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('clearConfirmDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>{t('cancel')}</AlertDialogClose>
            <Button variant="destructive" onClick={handleConfirmClear}>
              {t('confirmClear')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );
});
