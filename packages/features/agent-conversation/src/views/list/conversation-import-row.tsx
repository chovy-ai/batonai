import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Checkbox, PathText } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface ConversationImportRowProps {
  readonly sourceId: string;
  readonly onOpen: (id: string) => void;
}

const updated = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' });

export const ConversationImportRow = observer(function ConversationImportRow({
  sourceId,
  onOpen,
}: ConversationImportRowProps) {
  const service = useService(IAgentConversationService);
  const model = service.nativeHistory;
  const row = model.candidates.find((candidate) => candidate.sourceId === sourceId);
  const outcome = model.outcomes.find((value) => value.sourceId === sourceId);
  const choose = usePersistCallback((selection: boolean | 'indeterminate') =>
    service.selectHistoryEntry(sourceId, selection === true),
  );
  const open = usePersistCallback(() => {
    if (row?.importedId) {
      onOpen(row.importedId);
    }
  });
  if (!row) {
    return null;
  }
  return (
    <li className="flex min-w-0 items-start gap-3 rounded-md border border-border px-3 py-2">
      <div className="pt-1">
        <Checkbox
          aria-label={row.title}
          checked={model.selected.has(sourceId)}
          disabled={model.importing || Boolean(row.importedId)}
          onCheckedChange={choose}
        />
      </div>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="truncate text-label font-medium">{row.title}</p>
        <PathText value={row.cwd} />
        {outcome?.status === 'failed' && (
          <p role="alert" className="text-caption text-destructive">
            {outcome.message}
          </p>
        )}
      </div>
      <div className="grid justify-items-end gap-1">
        <time className="text-caption text-muted-foreground" dateTime={row.updatedAt}>
          {updated.format(new Date(row.updatedAt))}
        </time>
        {row.importedId && (
          <Button variant="ghost" size="xs" onClick={open}>
            查看已导入对话
          </Button>
        )}
      </div>
    </li>
  );
});
