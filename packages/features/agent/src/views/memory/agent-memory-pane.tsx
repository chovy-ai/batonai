import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { AlertDialog, Button, Dialog } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentMemoryDocument } from './agent-memory-document';
import { AgentMemoryTree } from './agent-memory-tree';
import { memorySelectionId } from './memory-tree-nodes';

interface AgentMemoryPaneProps {
  agentId: string;
}

const confirmations = {
  delete: { title: '删除记忆？', description: '删除后可在回收站保留 30 天。', label: '删除' },
  restore: { title: '恢复记忆？', description: '这条记忆将恢复到原来的位置。', label: '恢复' },
  clear: {
    title: '清空记忆？',
    description: '所有记忆将移到回收站，30 天后永久删除。',
    label: '清空记忆',
  },
  select: { title: '放弃记忆改动？', description: '未保存的记忆改动将被丢弃。', label: '放弃' },
};

export const AgentMemoryPane = observer(function AgentMemoryPane({
  agentId,
}: AgentMemoryPaneProps) {
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const [action, setAction] = useState<keyof typeof confirmations>();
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
  const prompt = action ? confirmations[action] : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-5 sm:p-6">
      <h3 className="text-section font-medium">记忆</h3>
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
          这条记忆已被智能体更新
          <Button size="xs" onClick={reload}>
            重新读取
          </Button>
          <Button size="xs" variant="outline" onClick={overwrite}>
            覆盖
          </Button>
        </div>
      )}
      <Dialog
        title="这条记忆已被智能体更新"
        description="重新读取会丢弃本次改动。你也可以覆盖智能体保存的版本。"
        open={Boolean(model?.conflict && !dismissedConflict)}
        onOpenChange={keep}
        busy={model?.saving}
        footer={
          <>
            <Button variant="outline" onClick={reload}>
              重新读取
            </Button>
            <Button onClick={overwrite} disabled={model?.saving}>
              覆盖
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
        title={prompt?.title ?? ''}
        description={prompt?.description ?? ''}
        confirmLabel={prompt?.label ?? '确认'}
        error={model?.error?.message}
        variant={action === 'restore' ? 'default' : 'destructive'}
      />
    </div>
  );
});
