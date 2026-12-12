import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ConversationMessage } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ISessionBaseService, type TurnRow } from '../../session-base/session-base.interface';
import type { WorkEntryDisclosureProps } from '../conversation-view-state';
import { conversationMessages } from '../i18n';
import { ConversationInteraction } from '../interaction/conversation-interaction';
import { ConversationMessageMarkdown } from './conversation-message-markdown';
import { ConversationReplyFooter } from './conversation-reply-footer';
import { ConversationToolEntry } from './conversation-tool-entry';
import { ConversationToolRows } from './conversation-tool-rows';
import { ConversationUserMessage } from './conversation-user-message';

interface ConversationTurnRowProps extends WorkEntryDisclosureProps {
  readonly sessionKey: string;
  readonly readOnly?: boolean;
  readonly row: TurnRow;
  readonly revealBody?: boolean;
  readonly finalItemId?: string;
  readonly turnId: string;
  readonly forkAction: ReactNode;
  readonly onOpenConversation?: (id: string) => void;
  readonly onOpenDelegation?: (taskId: string) => void;
}

export const ConversationTurnRow = observer(function ConversationTurnRow({
  sessionKey,
  readOnly,
  row,
  revealBody,
  finalItemId,
  turnId,
  entryDisclosures,
  onEntryDisclosureChange,
  forkAction,
  onOpenConversation,
  onOpenDelegation,
}: ConversationTurnRowProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const conversation = service.session(sessionKey);

  if (row.type === 'user_message') {
    return (
      <ConversationUserMessage
        sessionKey={sessionKey}
        messageId={row.id}
        revealBody={revealBody}
        onOpenConversation={onOpenConversation}
      />
    );
  }
  if (row.type === 'delegation') {
    const ConversationDelegationEntry = service.slots(sessionKey).delegation;
    if (!ConversationDelegationEntry) {
      return null;
    }
    return (
      <div data-conversation-anchor={row.id}>
        <ConversationDelegationEntry
          sessionKey={sessionKey}
          itemId={row.id}
          onOpenDelegation={onOpenDelegation}
          onOpenConversation={onOpenConversation}
        />
      </div>
    );
  }
  if (row.type === 'interaction') {
    return (
      <ConversationInteraction
        sessionKey={sessionKey}
        interactionId={row.id}
        readOnly={readOnly}
        inline
      />
    );
  }
  if (row.type === 'compaction') {
    return <ConversationToolEntry sessionKey={sessionKey} itemId={row.id} />;
  }
  if (row.type === 'tool_group') {
    return (
      <ConversationToolRows
        sessionKey={sessionKey}
        ids={row.ids}
        entryDisclosures={entryDisclosures}
        onEntryDisclosureChange={onEntryDisclosureChange}
      />
    );
  }
  const item = conversation?.items.get(row.id);
  if (item?.kind === 'reasoning') {
    return (
      <ConversationToolEntry
        sessionKey={sessionKey}
        itemId={row.id}
        open={entryDisclosures?.get(row.id)}
        onDisclosureChange={onEntryDisclosureChange}
      />
    );
  }
  const text = item?.text;
  const hasText = Boolean(text?.trim());
  const isFinalReply = row.id === finalItemId;
  if (!hasText && !isFinalReply) {
    return null;
  }
  return (
    <ConversationMessage
      label={t('agentReply')}
      footer={
        isFinalReply && (
          <ConversationReplyFooter sessionKey={sessionKey} turnId={turnId} itemId={row.id}>
            {forkAction}
          </ConversationReplyFooter>
        )
      }
    >
      {hasText && text ? (
        <div
          data-conversation-quote-source={row.id}
          data-conversation-find-body={row.id}
          tabIndex={-1}
          className="min-w-0 rounded-md focus:outline-2 focus:outline-offset-2 focus:outline-ring"
        >
          <ConversationMessageMarkdown
            text={text}
            sessionKey={sessionKey}
            streaming={item?.status === 'in_progress'}
          />
        </div>
      ) : (
        <p className="text-label text-muted-foreground">{t('emptyReply')}</p>
      )}
    </ConversationMessage>
  );
});
