import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AttentionDot, SidebarTreeItem, SidebarTreeSection } from '@batonai/ui/components';
import { BellDot, Bot, CircleUser, ListTodo } from '@batonai/ui/icons';
import { memo } from 'react';
import type { BoardViewPreset } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export interface WorkPanelViewsSectionProps {
  readonly activePreset?: BoardViewPreset;
  readonly allIssuesCount: number;
  readonly myIssuesCount: number;
  readonly myAgentsCount: number;
  readonly activeAgentCount: number;
  readonly unreadCount: number;
  readonly onSelectPreset: (preset: BoardViewPreset) => void;
}

export const WorkPanelViewsSection = memo(function WorkPanelViewsSection({
  activePreset,
  allIssuesCount,
  myIssuesCount,
  myAgentsCount,
  activeAgentCount,
  unreadCount,
  onSelectPreset,
}: WorkPanelViewsSectionProps) {
  const t = useTranslator(taskBoardMessages);
  const handleSelectAll = usePersistCallback(() => onSelectPreset('all'));
  const handleSelectMyIssues = usePersistCallback(() => onSelectPreset('my_issues'));
  const handleSelectMyAgents = usePersistCallback(() => onSelectPreset('my_agents'));
  const handleSelectUnread = usePersistCallback(() => onSelectPreset('unread'));

  return (
    <SidebarTreeSection title={t('sectionViews')} collapsible={false}>
      <SidebarTreeItem
        label={t('presetAll')}
        size="comfortable"
        icon={<ListTodo size={14} aria-hidden="true" />}
        count={allIssuesCount}
        active={activePreset === 'all'}
        onClick={handleSelectAll}
      />
      <SidebarTreeItem
        label={t('presetMyIssues')}
        size="comfortable"
        icon={<CircleUser size={14} aria-hidden="true" />}
        count={myIssuesCount}
        active={activePreset === 'my_issues'}
        onClick={handleSelectMyIssues}
      />
      <SidebarTreeItem
        label={t('presetMyAgents')}
        size="comfortable"
        icon={<Bot size={14} aria-hidden="true" />}
        indicator={activeAgentCount > 0 ? <AttentionDot tone="accent" /> : undefined}
        count={myAgentsCount}
        active={activePreset === 'my_agents'}
        onClick={handleSelectMyAgents}
      />
      <SidebarTreeItem
        label={t('presetUnread')}
        size="comfortable"
        icon={<BellDot size={14} aria-hidden="true" />}
        count={unreadCount}
        countTone="accent"
        active={activePreset === 'unread'}
        onClick={handleSelectUnread}
      />
    </SidebarTreeSection>
  );
});
