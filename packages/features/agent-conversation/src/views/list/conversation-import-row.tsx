import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Checkbox, PathText } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationImportRowProps {
  readonly sourceId: string;
  readonly onOpen: (id: string) => void;
}

export const ConversationImportRow = observer(function ConversationImportRow({
  sourceId,
  onOpen,
}: ConversationImportRowProps) {
  const t = useTranslator(conversationMessages);
  const locale = useLocale();
  const updated = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }), [locale]);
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
    <div className="flex min-w-0 items-start gap-3 ring-shadow-divider-bottom px-3 pt-2 pb-2.25">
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
            {t('viewImportedConversation')}
          </Button>
        )}
      </div>
    </div>
  );
});
