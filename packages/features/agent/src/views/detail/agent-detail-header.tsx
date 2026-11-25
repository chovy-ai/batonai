import { useService } from '@batonai/bedrock/di/react';
import { useCopyFeedback, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  CopyFeedbackIcon,
  DropdownMenu,
  type MenuEntry,
  PageHeader,
  Tooltip,
} from '@batonai/ui/components';
import {
  Copy,
  Folder,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Settings,
} from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentAvatar } from '../shared/agent-avatar';
import { reportedFailure } from '../shared/agent-presentation';

interface AgentDetailHeaderProps {
  agentId: string;
  inspectorOpen: boolean;
  onInspectorOpenChange: (open: boolean) => void;
  onOpenList: () => void;
  onSettings: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
}

export const AgentDetailHeader = observer(function AgentDetailHeader({
  agentId,
  inspectorOpen,
  onInspectorOpenChange,
  onOpenList,
  onSettings,
  onDuplicate,
  onArchive,
}: AgentDetailHeaderProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const archived = Boolean(agent?.archivedAt);
  const {
    copy,
    status: copyStatus,
    announcement,
  } = useCopyFeedback(agentId, {
    copiedLabel: t('copiedAgentId'),
    errorLabel: t('copyAgentIdError'),
  });
  const toggle = usePersistCallback(() => onInspectorOpenChange(!inspectorOpen));
  const restore = usePersistCallback(() => void service.restore(agentId).catch(reportedFailure));
  const openCrumb = usePersistCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onOpenList();
  });
  const crumbs = useMemo(() => [{ label: t('agent'), href: '/agents', onClick: openCrumb }], [t]);
  const menu = useMemo<readonly MenuEntry[]>(
    () => [
      { id: 'settings', label: t('settings'), icon: <Settings />, onSelect: onSettings },
      { id: 'copy', label: t('copyAgentId'), icon: <Copy />, onSelect: copy },
      { id: 'duplicate', label: t('duplicate'), onSelect: onDuplicate },
      { id: 'separator', type: 'separator' },
      archived
        ? { id: 'restore', label: t('restore'), icon: <RotateCcw />, onSelect: restore }
        : {
            id: 'archive',
            label: t('archiveAgent'),
            icon: <Folder />,
            variant: 'destructive',
            onSelect: onArchive,
          },
    ],
    [t, onSettings, onDuplicate, archived, onArchive, copy],
  );
  const inspectorLabel = inspectorOpen ? t('collapseInspector') : t('expandInspector');

  return (
    <PageHeader
      variant="detail"
      breadcrumbs={crumbs}
      currentIcon={agent && <AgentAvatar agentId={agentId} size="xs" />}
      title={agent?.name ?? t('agentDetailFallback')}
      actions={
        agent && (
          <>
            {!archived && (
              <Tooltip content={t('settings')}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t('settings')}
                  onClick={onSettings}
                >
                  <Settings />
                </Button>
              </Tooltip>
            )}
            <DropdownMenu
              items={menu}
              align="end"
              trigger={
                <Button size="icon-sm" variant="ghost" aria-label={t('moreActions')}>
                  <CopyFeedbackIcon status={copyStatus} idle="menu" />
                </Button>
              }
            />
            <span role="status" className="sr-only">
              {announcement}
            </span>
            <Tooltip content={inspectorLabel}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={inspectorLabel}
                aria-expanded={inspectorOpen}
                onClick={toggle}
              >
                {inspectorOpen ? <PanelRightClose /> : <PanelRightOpen />}
              </Button>
            </Tooltip>
          </>
        )
      }
    />
  );
});
