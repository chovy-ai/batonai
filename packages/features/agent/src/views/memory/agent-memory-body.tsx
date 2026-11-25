import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  CodeEditor,
  ConversationMarkdown,
  EmptyState,
  Spinner,
} from '@batonai/ui/components';
import { BookOpen } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';

interface AgentMemoryBodyProps {
  agentId: string;
  preview: boolean;
}

const maxBytes = 8 * 1024;

export const AgentMemoryBody = observer(function AgentMemoryBody({
  agentId,
  preview,
}: AgentMemoryBodyProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const index = model?.selected.kind === 'index';
  const editing = model?.selected.kind === 'entry' && !archived;
  const status = index ? model?.status : model?.selectionLoad.status;
  const error = index ? model?.error : model?.selectionLoad.error;
  const change = usePersistCallback((text: string) => service.setMemoryDocument(agentId, text));
  const save = usePersistCallback(() => void service.saveMemory(agentId).catch(reportedFailure));
  const reload = usePersistCallback(() => void service.reloadMemory(agentId));

  if (status === 'error') {
    return (
      <EmptyState
        title={t('loadMemoryFailed')}
        description={error?.message}
        action={
          <Button size="sm" onClick={reload}>
            {t('retry')}
          </Button>
        }
      />
    );
  }
  if (status !== 'ready' || !model) {
    return (
      <div className="grid flex-1 place-items-center" role="status">
        <Spinner />
        <span className="sr-only">{t('loading')}</span>
      </div>
    );
  }
  if (index && !model.entries.length) {
    return (
      <div className="grid flex-1 place-items-center p-4 text-center">
        <div className="grid max-w-64 gap-2 justify-items-center text-caption text-muted-foreground">
          <BookOpen size={18} />
          {t('noMemoryYet')}
        </div>
      </div>
    );
  }
  const document = index ? (model.index?.index ?? '') : model.document;
  if (preview && editing) {
    return (
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto p-4">
        <h3 className="mb-2 text-section font-medium">{model.selectedEntry?.title}</h3>
        <p className="mb-4 text-caption text-muted-foreground">
          {model.selectedEntry?.description}
        </p>
        <ConversationMarkdown
          text={document.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, '').trimStart()}
          appearance="document"
        />
      </div>
    );
  }
  return (
    <>
      <div className="min-h-48 flex-1">
        <CodeEditor
          label={index ? 'MEMORY.md' : t('memoryDocumentAria')}
          value={document}
          readOnly={!editing || model.saving}
          onChange={editing ? change : undefined}
          onSave={editing && !model.conflict ? save : undefined}
          maxBytes={index ? undefined : maxBytes}
        />
      </div>
      {error && !model.conflict && (
        <p className="px-4 py-2 text-caption text-destructive" role="alert">
          {error.message}
        </p>
      )}
    </>
  );
});
