import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Banner, Button, EmptyState } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface Props {
  readonly draftKey: string;
  readonly blocked: boolean;
}

export const NewConversationSidePanel = observer(function NewConversationSidePanel({
  draftKey,
  blocked,
}: Props) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const draft = service.draft(draftKey);
  const start = usePersistCallback(() => service.createSideFromDraft(draftKey));
  if (!draft) {
    return null;
  }
  return (
    <section className="grid gap-3" aria-label={t('sideEntryRegion')}>
      <EmptyState title={t('startSideConversationEmpty')} />
      {draft.error && (
        <Banner
          variant="warning"
          title={draft.sidePending ? t('sideCreateUncertainTitle') : t('sideCreateFailedTitle')}
          description={draft.error.message}
        />
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={draft.creating || (!draft.sidePending && (blocked || draft.uncertain))}
        onClick={start}
      >
        {draft.sidePending ? t('verifyAndCreateSide') : t('newSideConversation')}
      </Button>
    </section>
  );
});
