import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SegmentedControl, Tooltip, TruncatedText } from '@batonai/ui/components';
import { CircleCheck, FileText, Lock, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from '../shared/agent-presentation';

export const AgentMemoryToolbar = observer(function AgentMemoryToolbar({
  agentId,
  mode,
  onModeChange,
  onDelete,
}: {
  agentId: string;
  mode: string;
  onModeChange: (mode: string) => void;
  onDelete: () => void;
}) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const model = service.memory(agentId);
  const archived = Boolean(service.agent(agentId)?.archivedAt);
  const selected = model?.selected;
  const index = selected?.kind === 'index';
  const trash = selected?.kind === 'trash';
  const path =
    selected?.kind === 'entry'
      ? selected.path
      : selected?.kind === 'trash'
        ? model?.trash.find((item) => item.trashPath === selected.trashPath)?.originalPath
        : 'MEMORY.md';
  const editing = selected?.kind === 'entry' && !archived;
  const status = index ? model?.status : model?.selectionLoad.status;
  const save = usePersistCallback(() => void service.saveMemory(agentId).catch(reportedFailure));
  const options = useMemo(
    () => [
      { value: 'document', label: t('memoryDocumentMode') },
      { value: 'source', label: t('memorySourceMode') },
    ],
    [t],
  );
  const readOnly = !editing;
  let badge = t('saved');
  if (index) {
    badge = t('memoryAutoIndex');
  } else if (trash) {
    badge = t('memoryTrashBadge');
  } else if (archived) {
    badge = t('readOnly');
  }
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 pl-5.5 pr-16.75 ring-shadow-bottom">
      <FileText size={14} className="-mr-0.5 shrink-0 text-accent" />
      <span className="relative top-px min-w-0 flex-1 font-mono text-task-property font-medium text-muted-foreground">
        <TruncatedText text={path?.replaceAll('/', ' / ') ?? ''} />
      </span>
      <span className="relative left-0.5 flex">
        <SegmentedControl
          label={t('memoryViewModeAria')}
          value={mode}
          options={options}
          onValueChange={onModeChange}
          size="document"
        />
      </span>
      {editing && status === 'ready' && (
        <Tooltip content={t('deleteMemoryAria')}>
          <Button
            size="icon-sm"
            variant="subtle"
            aria-label={t('deleteMemoryAria')}
            onClick={onDelete}
            disabled={model?.saving}
          >
            <Trash className="relative left-0.5 size-3.75" />
          </Button>
        </Tooltip>
      )}
      {editing && (model?.dirty || model?.saving) ? (
        <Button size="task-xs" onClick={save} disabled={model.saving || model.conflict}>
          {model.saving ? t('saving') : t('save')}
        </Button>
      ) : (
        <Badge size="document" variant={readOnly ? 'soft' : 'success'}>
          {readOnly ? <Lock size={12.5} /> : <CircleCheck size={12.5} />}
          {badge}
        </Badge>
      )}
      <span aria-hidden="true" className="absolute right-13.75 h-4.5 w-px ring-shadow-left" />
    </header>
  );
});
