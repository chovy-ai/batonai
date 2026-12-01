import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationPlanSteps,
  ConversationToolDetails,
  ConversationToolProvider,
  Spinner,
} from '@batonai/ui/components';
import { ListTodo } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type IItemModel, ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import { resolveToolIcon, statusLabel, toolDetail, toolTitle } from './tool-call-presentation';
import {
  isFailedActivity,
  reasoningBody,
  structuredToolText,
  toolDuration,
  toolMetric,
  toolPlanSteps,
} from './tool-presentation';

function activityIcon(item: IItemModel) {
  if (item.kind === 'background_task' && item.status === 'in_progress') {
    return <Spinner size="sm" />;
  }
  return resolveToolIcon(item.kind, item.data.tool, item.data.server);
}

function activityProvider(item: IItemModel, failed: boolean) {
  if (item.kind === 'background_task') {
    return <ConversationToolProvider name="BG TASK" kind="background" />;
  }
  const { server } = item.data;
  return server && <ConversationToolProvider name={server} failed={failed} />;
}

export const ConversationToolCall = observer(function ConversationToolCall({
  sessionKey,
  itemId,
  open,
  onDisclosureChange,
}: {
  readonly sessionKey: string;
  readonly itemId: string;
  readonly open?: boolean;
  readonly onDisclosureChange?: (id: string, open: boolean) => void;
}) {
  const t = useTranslator(conversationMessages);
  const item = useService(ISessionBaseService).session(sessionKey)?.items.get(itemId);
  const onOpen = usePersistCallback((next: boolean) => onDisclosureChange?.(itemId, next));
  if (!item) {
    return null;
  }
  const { data, errorMessage, kind, output, text } = item;
  const result = output || structuredToolText(data.result) || text;
  const reasoning = kind === 'reasoning';
  const failed = isFailedActivity(item);
  const plan = toolPlanSteps(item);
  const duration = kind === 'tool_call' ? toolMetric(item) : toolDuration(item);
  const statusText = statusLabel(item, t) ?? (!reasoning && !duration && t('activityCompleted'));
  const title = plan ? t('planUpdated') : toolTitle(item, t);
  return (
    <ConversationToolDetails
      anchorId={itemId}
      open={open}
      onOpenChange={onOpen}
      title={title}
      titlePrefix={activityProvider(item, failed)}
      resultFooter={
        data.server && item.status === 'completed'
          ? t('mcpResultFooter', { server: data.server, duration: duration ?? '' })
          : data.server
      }
      detail={kind === 'command' ? undefined : toolDetail(item)}
      cwd={kind === 'command' ? data.cwd : undefined}
      appearance={reasoning ? 'reasoning' : 'tool'}
      status={failed ? 'failed' : item.status}
      exitCode={data.exitCode}
      input={plan ? undefined : structuredToolText(data.input)}
      monospaceTitle={kind === 'background_task' || Boolean(data.server)}
      icon={plan ? <ListTodo /> : activityIcon(item)}
      command={data.command}
      output={reasoning ? reasoningBody(text) : result}
      error={errorMessage && errorMessage !== result ? errorMessage : undefined}
      summary={[statusText, duration].filter(Boolean).join(' · ')}
    >
      {plan && <ConversationPlanSteps steps={plan} />}
    </ConversationToolDetails>
  );
});
