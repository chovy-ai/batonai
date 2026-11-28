import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Avatar, Select, TaskPill, TaskPropertyLabel } from '@batonai/ui/components';
import { Bot, User } from '@batonai/ui/icons';
import { memo, useMemo } from 'react';
import type { Agent, IssueAssigneeKind } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { AgentProviderIcon } from './agent-provider-icon';
import { formatUserDisplayName } from './issue-format';

export interface IssueAssigneeSelectProps {
  readonly id?: string;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly agents: readonly Agent[];
  readonly onChange: (kind?: IssueAssigneeKind, id?: string) => void;
  readonly size?: 'sm' | 'default';
  readonly appearance?: 'field' | 'toolbar' | 'tray' | 'pill' | 'inline' | 'actor';
  readonly pillBadge?: boolean;
  readonly disabled?: boolean;
}

const UNASSIGNED = '__unassigned__';
const USER_SELF = 'user:self';

function resolveAssigneeDisplay(
  assigneeKind: IssueAssigneeKind | undefined,
  assigneeId: string | undefined,
  agents: readonly Agent[],
  userAuthorLabel: string,
  unassignedLabel: string,
  iconSize: number,
) {
  if (assigneeKind === 'agent' && assigneeId) {
    const selectedAgent = agents.find((agent) => agent.agentId === assigneeId);
    return {
      value: `agent:${assigneeId}`,
      icon: selectedAgent ? (
        <AgentProviderIcon provider={selectedAgent.provider} size={iconSize} />
      ) : (
        <Bot size={iconSize} aria-hidden="true" className="shrink-0" />
      ),
      text: selectedAgent?.name ?? assigneeId,
    };
  }
  if (assigneeKind === 'agent') {
    return {
      value: UNASSIGNED,
      icon: <Bot size={13} aria-hidden="true" className="shrink-0" />,
      text: 'Agent',
    };
  }
  if (assigneeKind === 'user') {
    const userName = formatUserDisplayName(assigneeId, userAuthorLabel);
    return {
      value: USER_SELF,
      icon: (
        <Avatar
          name={userName}
          fallback={userName.slice(0, 1)}
          size="2xs"
          tone="accent"
          decorative
        />
      ),
      text: userName,
    };
  }
  return { value: UNASSIGNED, icon: undefined, text: unassignedLabel };
}

export const IssueAssigneeSelect = memo(function IssueAssigneeSelect({
  id,
  assigneeKind,
  assigneeId,
  agents,
  onChange,
  size = 'sm',
  appearance = 'field',
  pillBadge = false,
  disabled = false,
}: IssueAssigneeSelectProps) {
  const t = useTranslator(taskBoardMessages);
  const {
    value,
    icon: selectedIcon,
    text: selectedText,
  } = resolveAssigneeDisplay(
    assigneeKind,
    assigneeId,
    agents,
    t('userAuthor'),
    t('unassigned'),
    ['inline', 'pill', 'actor'].includes(appearance) ? 14 : 13,
  );

  const options = useMemo(
    () => [
      { value: UNASSIGNED, label: t('unassigned') },
      {
        value: USER_SELF,
        label: t('assigneeUser'),
        icon: <User size={13} aria-hidden="true" />,
      },
      ...agents.map((agent) => ({
        value: `agent:${agent.agentId}`,
        label: agent.name,
        icon: <AgentProviderIcon provider={agent.provider} size={13} />,
      })),
    ],
    [agents, t],
  );

  const handleValueChange = usePersistCallback((next: string) => {
    if (next === UNASSIGNED) {
      onChange(undefined, undefined);
      return;
    }
    if (next === USER_SELF) {
      onChange('user', 'user');
      return;
    }
    if (next.startsWith('agent:')) {
      onChange('agent', next.slice(6));
    }
  });

  const selectedLabel = pillBadge ? (
    <TaskPill size="actor" label={selectedText} icon={selectedIcon} outlined />
  ) : appearance === 'pill' ? (
    <TaskPropertyLabel label={selectedText} icon={selectedIcon} />
  ) : (
    <span className="inline-flex min-w-0 items-center gap-1.5 [&_svg]:size-3.5">
      {selectedIcon}
      <span
        className={
          appearance === 'inline' && assigneeKind
            ? 'truncate text-label font-medium text-foreground'
            : 'truncate'
        }
      >
        {selectedText}
      </span>
    </span>
  );

  return (
    <Select
      id={id}
      value={value}
      onValueChange={handleValueChange}
      options={options}
      size={size}
      appearance={appearance}
      disabled={disabled}
      aria-label={t('assigneeLabel')}
      selectedLabel={selectedLabel}
    />
  );
});
