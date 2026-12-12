import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, DocumentStatus } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type KeyboardEvent, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { formatAgentDate, reportedFailure } from '../shared/agent-presentation';
import { AgentMemoryBody } from './agent-memory-body';
import { AgentMemoryToolbar } from './agent-memory-toolbar';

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
  const t = useTranslator(agentMessages);
  const locale = useLocale();
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const [mode, setMode] = useState('document');
  const selected = model?.selected;
  const index = selected?.kind === 'index';
  const trash =
    selected?.kind === 'trash'
      ? model?.trash.find(({ trashPath }) => selected.trashPath === trashPath)
      : undefined;
  const editing = selected?.kind === 'entry' && !archived;
  const status = index ? model?.status : model?.selectionLoad.status;
  const save = usePersistCallback(() => void service.saveMemory(agentId).catch(reportedFailure));
  const shortcut = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (
      !event.defaultPrevented &&
      (event.metaKey || event.ctrlKey) &&
      event.key.toLowerCase() === 's'
    ) {
      event.preventDefault();
      if (editing && model?.dirty && !model.saving && !model.conflict) {
        save();
      }
    }
  });
  return (
    <section
      aria-label={t('memoryDocumentAria')}
      tabIndex={-1}
      className="flex min-h-72 min-w-0 flex-1 flex-col ring-shadow-left"
      onKeyDown={shortcut}
    >
      <AgentMemoryToolbar
        agentId={agentId}
        mode={mode}
        onModeChange={setMode}
        onDelete={onDelete}
      />
      {trash && (
        <p className="px-4 py-2 text-caption text-muted-foreground ring-shadow-bottom">
          {t('memoryDeletedAt', { date: formatAgentDate(trash.deletedAt, locale) })}
        </p>
      )}
      <AgentMemoryBody agentId={agentId} preview={mode === 'document'} />
      {status === 'ready' && model?.selectionLoad.error && !model.conflict && (
        <p className="px-4 py-2 text-caption text-destructive" role="alert">
          {model.selectionLoad.error.message}
        </p>
      )}
      {trash && !archived && status === 'ready' && (
        <div className="flex justify-end p-2 ring-shadow-top">
          <Button size="sm" onClick={onRestore}>
            {t('restore')}
          </Button>
        </div>
      )}
      <DocumentStatus
        value={index ? (model?.index?.index ?? '') : (model?.document ?? '')}
        editable={editing}
        invalidDocument={model?.invalidDocument}
        maxBytes={index ? null : 8192}
      />
    </section>
  );
});
