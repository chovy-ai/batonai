import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Tooltip } from '@batonai/ui/components';
import { Ellipsis } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';

export const ConversationHeaderBreadcrumb = observer(function ConversationHeaderBreadcrumb({
  conversationId,
  projectLabel,
  onOpenConversation,
}: {
  readonly conversationId: string;
  readonly projectLabel?: string;
  readonly onOpenConversation: (id: string) => void;
}) {
  const service = useService(IAgentConversationService);
  const summary =
    service.list.summaries.get(conversationId) ?? service.conversation(conversationId)?.summary;
  const sourceId =
    summary?.parentConversationId ??
    summary?.side?.sourceConversationId ??
    summary?.fork?.sourceConversationId;
  const sourceTitle = sourceId
    ? conversationTitle(service.list.summaries.get(sourceId)?.title)
    : '';
  const openSource = usePersistCallback(() => {
    if (sourceId) {
      onOpenConversation(sourceId);
    }
  });
  return (
    <>
      {projectLabel && (
        <>
          <span className="max-w-28 shrink-0 truncate text-caption @[800px]:text-stream-label text-muted-foreground">
            {projectLabel}
          </span>
          <span
            aria-hidden="true"
            className="text-caption @[800px]:text-stream-label text-muted-foreground opacity-45"
          >
            /
          </span>
        </>
      )}
      {sourceId && (
        <>
          <Tooltip content={sourceTitle}>
            <span className="flex shrink-0 [&>button]:h-5.5 [&>button]:px-1.5 @[800px]:[&>button]:px-0 [&>button]:font-medium @[800px]:[&>button]:font-normal [&>button]:text-muted-foreground [&>button]:text-caption @[800px]:[&>button]:text-stream-label">
              <Button variant="ghost" size="xs" onClick={openSource} aria-label={sourceTitle}>
                <span className="hidden max-w-42.5 @[800px]:max-w-64 truncate @[500px]:block">
                  {sourceTitle}
                </span>
                <span className="font-mono @[500px]:hidden">
                  <Ellipsis size={16} aria-hidden="true" />
                </span>
              </Button>
            </span>
          </Tooltip>
          <span
            aria-hidden="true"
            className="text-caption @[800px]:text-stream-label text-muted-foreground opacity-45"
          >
            /
          </span>
        </>
      )}
    </>
  );
});
