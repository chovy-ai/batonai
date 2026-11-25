import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AlertDialog, Button, Dialog } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import { type AgentMessageKey, agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentMemoryDocument } from './agent-memory-document';
import { AgentMemoryTree } from './agent-memory-tree';
import { memorySelectionId } from './memory-tree-nodes';

interface AgentMemoryPaneProps {
  agentId: string;
}

const confirmationKeys: Record<
  'delete' | 'restore' | 'clear' | 'select',
  { title: AgentMessageKey; description: AgentMessageKey; label: AgentMessageKey }
> = {
  delete: { title: 'memoryDeleteTitle', description: 'memoryDeleteDescription', label: 'delete' },
  restore: {
    title: 'memoryRestoreTitle',
    description: 'memoryRestoreDescription',
    label: 'restore',
  },
  clear: {
    title: 'memoryClearTitle',
    description: 'memoryClearDescription',
    label: 'memoryClearAction',
  },
  select: {
    title: 'memoryDiscardTitle',
    description: 'memoryDiscardDescription',
    label: 'discard',
  },
};

export const AgentMemoryPane = observer(function AgentMemoryPane({
  agentId,
}: AgentMemoryPaneProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const [action, setAction] = useState<keyof typeof confirmationKeys>();
  const [next, setNext] = useState<MemorySelection>();
  const [busy, setBusy] = useState(false);
  const [dismissedConflict, setDismissedConflict] = useState(false);
  const selected = model?.selected;
  const select = usePersistCallback((selection: MemorySelection) => {
    if (
      !model ||
      model.saving ||
      busy ||
      memorySelectionId(model.selected) === memorySelectionId(selection)
    ) {
      return;
    }
    if (model.dirty) {
      setNext(selection);
      setAction('select');
    } else {
      setDismissedConflict(false);
      void service.selectMemory(agentId, selection);
    }
  });
  const clear = usePersistCallback(() => setAction('clear'));
  const remove = usePersistCallback(() => setAction('delete'));
  const restore = usePersistCallback(() => setAction('restore'));
  const close = usePersistCallback((open: boolean) => {
    if (!open) {
      setAction(undefined);
    }
  });
  const confirm = usePersistCallback(() => {
    const operation =
      action === 'clear'
        ? service.clearMemory(agentId)
        : action === 'delete' && selected?.kind === 'entry'
          ? service.deleteMemory(agentId, selected.path)
          : action === 'restore' && selected?.kind === 'trash'
            ? service.restoreMemory(agentId, selected.trashPath)
            : action === 'select' && next
              ? service.selectMemory(agentId, next)
              : undefined;
    if (operation) {
      setBusy(true);
      setDismissedConflict(false);
      void operation
        .then(() => setAction(undefined))
        .catch(reportedFailure)
        .finally(() => setBusy(false));
    }
  });
  const reload = usePersistCallback(() => void service.reloadMemory(agentId));
  const keep = usePersistCallback((open: boolean) => setDismissedConflict(!open));
  const overwrite = usePersistCallback(
    () => void service.saveMemory(agentId, true).catch(reportedFailure),
  );
  const prompt = action ? confirmationKeys[action] : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-5 sm:p-6">
      <h3 className="text-section font-medium">{t('memoryTitle')}</h3>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border md:flex-row">
        <AgentMemoryTree agentId={agentId} onSelect={select} onClear={clear} />
        <AgentMemoryDocument
          key={selected ? memorySelectionId(selected) : 'index'}
          agentId={agentId}
          onDelete={remove}
          onRestore={restore}
        />
      </div>
      {model?.conflict && dismissedConflict && (
        <div className="flex items-center gap-2 text-caption text-destructive" role="alert">
          {t('memoryConflictTitle')}
          <Button size="xs" onClick={reload}>
            {t('reloadMemory')}
          </Button>
          <Button size="xs" variant="outline" onClick={overwrite}>
            {t('overwriteMemory')}
          </Button>
        </div>
      )}
      <Dialog
        title={t('memoryConflictTitle')}
        description={t('memoryConflictDescription')}
        open={Boolean(model?.conflict && !dismissedConflict)}
        onOpenChange={keep}
        busy={model?.saving}
        footer={
          <>
            <Button variant="outline" onClick={reload}>
              {t('reloadMemory')}
            </Button>
            <Button onClick={overwrite} disabled={model?.saving}>
              {t('overwriteMemory')}
            </Button>
          </>
        }
      >
        {model?.selectionLoad.error && (
          <p className="text-caption text-muted-foreground">{model.selectionLoad.error.message}</p>
        )}
      </Dialog>
      <AlertDialog
        open={Boolean(prompt)}
        onOpenChange={close}
        onConfirm={confirm}
        busy={busy}
        title={prompt ? t(prompt.title) : ''}
        description={prompt ? t(prompt.description) : ''}
        confirmLabel={prompt ? t(prompt.label) : t('confirm')}
        error={model?.error?.message}
        variant={action === 'restore' ? 'default' : 'destructive'}
      />
    </div>
  );
});
