import type { IConversationModel } from '../../agent-conversation/agent-conversation.interface';
import type { HistoryRange } from '../conversation-view-state';

/** History pages exclude live pending input and queue rows until the latest page is visible. */
export function conversationTranscriptWindow(
  conversation: IConversationModel | undefined,
  range: HistoryRange | undefined,
) {
  const windowIds =
    range &&
    conversation?.orderedTurnIds.filter((id) => {
      const index = conversation.turns.get(id)?.turn.index ?? 0;
      return index >= range.start && (!range.hasLater || index <= range.end);
    });
  const showingHistory = Boolean(windowIds?.length);
  const turnIds = showingHistory && windowIds ? windowIds : conversation?.recentTurnIds;
  const atLatest = !showingHistory || !range?.hasLater;
  return {
    turnIds,
    showingHistory,
    hasPending: atLatest && Boolean(conversation?.pending.size),
    hasQueue:
      atLatest && Boolean(conversation?.queue.paused || conversation?.queue.submissionIds.length),
  };
}
