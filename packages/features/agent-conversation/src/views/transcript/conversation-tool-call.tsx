import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ConversationToolDetails, Spinner } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { resolveToolIcon, statusLabel, toolDetail, toolTitle } from './tool-call-presentation';
import { reasoningBody, structuredToolText, toolDuration, toolMetric } from './tool-presentation';

export const ConversationToolCall = observer(function ConversationToolCall({
  conversationId,
  itemId,
}: {
  readonly conversationId: string;
  readonly itemId: string;
}) {
  const t = useTranslator(conversationMessages);
  const item = useService(IAgentConversationService)
    .conversation(conversationId)
    ?.items.get(itemId);
  if (!item) {
    return null;
  }
  const { data, errorMessage, kind, output, text } = item;
  const result = output || structuredToolText(data.result) || text || errorMessage;
  const reasoning = kind === 'reasoning';
  const duration = kind === 'tool_call' ? toolMetric(item) : toolDuration(item);
  const statusText = statusLabel(item, t);
  const title = toolTitle(item, t);
  return (
    <ConversationToolDetails
      title={title}
      titlePrefix={
        kind === 'background_task' ? (
          <span className="rounded-sm bg-info px-1.5 font-mono text-stream-tag font-semibold text-info-foreground [&+span]:font-normal">
            BG TASK
          </span>
        ) : (
          data.server && (
            <span className="rounded-sm bg-mcp px-1.5 font-mono text-stream-badge font-semibold text-mcp-foreground">
              {data.server}
            </span>
          )
        )
      }
      resultFooter={
        data.server && item.status === 'completed'
          ? t('mcpResultFooter', { server: data.server, duration: duration ?? '' })
          : data.server
      }
      detail={toolDetail(item)}
      appearance={reasoning ? 'reasoning' : 'tool'}
      status={item.status}
      exitCode={data.exitCode}
      input={structuredToolText(data.input)}
      monospaceTitle={kind === 'command' || kind === 'background_task' || Boolean(data.server)}
      icon={
        kind === 'background_task' ? (
          <Spinner size="sm" />
        ) : (
          resolveToolIcon(kind, data.tool, data.server)
        )
      }
      command={data.command}
      output={reasoning ? reasoningBody(text) : result}
      summary={
        <span
          className={
            item.status === 'failed'
              ? 'text-destructive'
              : item.status === 'in_progress'
                ? 'text-info-foreground text-interaction'
                : 'text-muted-foreground'
          }
        >
          {[statusText, duration].filter(Boolean).join(' · ')}
        </span>
      }
    />
  );
});
