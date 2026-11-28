import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationRunningTaskBar, toast } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import {
  IAgentConversationService,
  type IItemModel,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationRunningTasksProps {
  readonly conversationId: string;
}

function taskSummaryLine(item: IItemModel, fallback: string): string {
  const source = item.data.command?.trim() || item.text.trim();
  if (!source) {
    return fallback;
  }
  const firstLine = source.split('\n').find((line) => line.trim().length > 0);
  return firstLine?.trim() ?? fallback;
}

function taskDetailsText(item: IItemModel): string | undefined {
  const parts = [
    item.data.command?.trim(),
    item.text.trim() !== item.data.command?.trim() ? item.text.trim() : '',
    item.output.trim(),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join('\n\n') : undefined;
}

/** Shows continuously running background tasks and active terminal commands above the composer. */
export const ConversationRunningTasks = observer(function ConversationRunningTasks({
  conversationId,
}: ConversationRunningTasksProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const backgroundCount = service.list.summaries.get(conversationId)?.backgroundTasks ?? 0;
  const [stoppingBackground, setStoppingBackground] = useState(false);

  const stopBackground = usePersistCallback(async () => {
    setStoppingBackground(true);
    const error = await service.stopBackgroundTasks(conversationId);
    setStoppingBackground(false);
    if (error) {
      toast.error(t('stopBackgroundFailed'), { description: error.message });
    }
  });
  const stopCommand = usePersistCallback(() => {
    service.interrupt(conversationId);
  });

  const runningItems: Array<{ readonly id: string; readonly item: IItemModel }> = [];
  let loadedBackground = 0;
  if (conversation) {
    for (const [id, item] of conversation.items) {
      if (item.status !== 'in_progress') {
        continue;
      }
      if (item.kind === 'background_task') {
        loadedBackground += 1;
        runningItems.push({ id, item });
      } else if (item.kind === 'command') {
        runningItems.push({ id, item });
      }
    }
  }
  const extraBackground = Math.max(0, backgroundCount - loadedBackground);
  if (runningItems.length === 0 && extraBackground === 0) {
    return null;
  }

  return (
    <div className="grid min-w-0 gap-1.5">
      {runningItems.map(({ id, item }) => {
        const isBackground = item.kind === 'background_task';
        return (
          <ConversationRunningTaskBar
            key={id}
            statusLabel={t('runningTerminalStatus')}
            title={taskSummaryLine(item, t(isBackground ? 'toolBackgroundTask' : 'toolCommand'))}
            details={taskDetailsText(item)}
            detailsLabel={t('taskDetails')}
            hideDetailsLabel={t('hideTaskDetails')}
            stopLabel={t('stop')}
            stopping={isBackground ? stoppingBackground : false}
            onStop={isBackground ? stopBackground : stopCommand}
          />
        );
      })}
      {extraBackground > 0 && (
        <ConversationRunningTaskBar
          statusLabel={t('runningTerminalStatus')}
          title={
            extraBackground === 1
              ? t('backgroundTerminalRunning')
              : t('backgroundTerminalCount', { count: extraBackground })
          }
          stopLabel={t('stop')}
          stopping={stoppingBackground}
          onStop={stopBackground}
        />
      )}
    </div>
  );
});
