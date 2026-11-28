import type { useTranslator } from '@batonai/ui';
import type { IConversationModel } from '../../agent-conversation/agent-conversation.interface';
import { formatMessageTimestamp, formatTurnDuration } from '../conversation-presentation';
import type { conversationMessages } from '../i18n';

type Translator = ReturnType<typeof useTranslator<(typeof conversationMessages.keys)[number]>>;

/** Summarizes loaded turns without copying or changing their message and tool data. */
export function conversationTurnNavigation(
  conversation: IConversationModel | undefined,
  turnIds: readonly string[],
  t: Translator,
) {
  return turnIds.map((id, index) => {
    const turn = conversation?.turns.get(id);
    const messageId = turn?.messageIds[0];
    const messageText = messageId
      ? conversation?.messages
          .get(messageId)
          ?.message.text.replace(/^(?:>[^\n]*\n|\n)+/, '')
          .replace(/\s+/g, ' ')
          .trim()
      : undefined;
    const finalText = turn?.finalItemId
      ? conversation?.items.get(turn.finalItemId)?.text.replace(/\s+/g, ' ').trim()
      : undefined;
    const timestamp = formatMessageTimestamp(turn?.turn.completedAt ?? turn?.turn.startedAt);
    const duration = formatTurnDuration(turn?.turn.startedAt, turn?.turn.completedAt);
    const paths = new Set(
      turn?.rows.flatMap((row) =>
        row.type === 'tool_group'
          ? row.ids.flatMap(
              (itemId) =>
                conversation?.items.get(itemId)?.data.changes?.map((change) => change.path) ?? [],
            )
          : [],
      ),
    );
    const work = [
      duration && t('workedFor', { duration }),
      paths.size > 0 && t('workFiles', { count: paths.size }),
    ]
      .filter(Boolean)
      .join(' · ');
    const title = t('turnNumber', { index: turn?.turn.index ?? index + 1 });
    return {
      id,
      summary: messageText ? `${title} · ${messageText.slice(0, 120)}` : title,
      detail: work || finalText?.slice(0, 96),
      timestamp,
      running: turn?.turn.status === 'running',
    };
  });
}
