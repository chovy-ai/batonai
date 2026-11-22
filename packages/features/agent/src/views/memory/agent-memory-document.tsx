import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
import { BookOpen, FileText, Lock, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { formatAgentDate, reportedFailure } from '../shared/agent-presentation';
import { AgentMemoryBody } from './agent-memory-body';

interface AgentMemoryDocumentProps {
  agentId: string;
  onDelete: () => void;
  onRestore: () => void;
}

export const AgentMemoryDocument = observer(function AgentMemoryDocument({
  agentId,
  onDelete,
  onRestore,
}: AgentMemoryDocumentProps) {
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const [preview, setPreview] = useState(false);
  const selected = model?.selected;
  const index = selected?.kind === 'index';
  const trash =
    selected?.kind === 'trash'
      ? model?.trash.find(({ trashPath }) => selected.trashPath === trashPath)
      : undefined;
  const editing = selected?.kind === 'entry' && !archived;
  const status = index ? model?.status : model?.selectionLoad.status;
  const path = index
    ? 'MEMORY.md'
    : selected?.kind === 'entry'
      ? selected.path
      : trash?.originalPath;
  const save = usePersistCallback(() => void service.saveMemory(agentId).catch(reportedFailure));
  const editMode = usePersistCallback(() => setPreview(false));
  const previewMode = usePersistCallback(() => setPreview(true));

  return (
    <div className="flex min-h-72 min-w-0 flex-1 flex-col">
      <header className="flex min-h-11 flex-wrap items-center gap-2 border-b border-border px-4 py-1 text-label">
        {index ? (
          <BookOpen size={14} className="text-link" />
        ) : (
          <FileText className="text-link" size={14} />
        )}
        <span className="min-w-0 flex-1 truncate">{path?.replaceAll('/', ' / ')}</span>
        {index && (
          <Badge variant="secondary">
            <Lock size={12} />
            自动生成 · 只读
          </Badge>
        )}
        {trash && (
          <Badge variant="secondary">
            <Trash size={12} />
            回收站
          </Badge>
        )}
        {editing && status === 'ready' && (
          <>
            <fieldset
              aria-label="记忆文档显示方式"
              className="flex gap-0.5 rounded-lg bg-muted p-0.5"
            >
              <Button
                size="xs"
                variant={preview ? 'ghost' : 'selected'}
                aria-pressed={!preview}
                onClick={editMode}
              >
                编辑
              </Button>
              <Button
                size="xs"
                variant={preview ? 'selected' : 'ghost'}
                aria-pressed={preview}
                onClick={previewMode}
              >
                预览
              </Button>
            </fieldset>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="删除记忆"
              onClick={onDelete}
              disabled={model?.saving}
            >
              <Trash />
            </Button>
            <Button
              size="sm"
              disabled={!model?.dirty || model.saving || model.conflict}
              onClick={save}
            >
              {model?.saving ? '保存中…' : '保存'}
            </Button>
          </>
        )}
      </header>
      {trash && (
        <p className="border-b border-border px-4 py-2 text-caption text-muted-foreground">{`删除时间：${formatAgentDate(trash.deletedAt)}`}</p>
      )}
      <AgentMemoryBody agentId={agentId} preview={preview} />
      {trash && !archived && status === 'ready' && (
        <footer className="flex justify-end border-t border-border p-2">
          <Button size="sm" onClick={onRestore}>
            恢复
          </Button>
        </footer>
      )}
    </div>
  );
});
