import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  Banner,
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { ConversationImage } from './conversation-image';
import { ConversationToolCall } from './conversation-tool-call';

interface ConversationToolEntryProps {
  readonly sessionKey: string;
  readonly itemId: string;
}

export const ConversationToolEntry = observer(function ConversationToolEntry({
  sessionKey,
  itemId,
}: ConversationToolEntryProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const item = service.session(sessionKey)?.items.get(itemId);
  if (!item) {
    return null;
  }
  const { data, errorMessage, kind, text } = item;
  if (kind === 'image' && data.fileId) {
    return (
      <ConversationImage
        sessionKey={sessionKey}
        fileId={data.fileId}
        label={t('agentGeneratedImage')}
      />
    );
  }
  if (kind === 'error') {
    return (
      <Banner
        appearance="conversation-error"
        variant="destructive"
        title={`${t('toolError')} · ${errorMessage ?? text}`}
        description={errorMessage ? text : undefined}
      />
    );
  }
  if (kind === 'compaction') {
    return (
      <ConversationCompactionDivider
        inProgress={item.status === 'in_progress'}
        label={item.status === 'in_progress' ? t('compactingContext') : t('compactedContext')}
      />
    );
  }
  if (kind === 'file_change' && data.changes?.length) {
    const Changes = service.slots(sessionKey).fileChanges;
    return Changes ? (
      <Changes sessionKey={sessionKey} itemId={itemId} />
    ) : (
      <ConversationFileChangeEntry files={data.changes} incomplete={data.changesIncomplete} />
    );
  }
  return <ConversationToolCall sessionKey={sessionKey} itemId={itemId} />;
});
