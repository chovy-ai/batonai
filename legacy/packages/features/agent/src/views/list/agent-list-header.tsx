import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, PageHeader, Tooltip } from '@batonai/ui/components';
import { Bot, Folder, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentListControls } from './agent-list-controls';
import { AgentListDisplay } from './agent-list-display';

interface AgentListHeaderProps {
  onCreate: () => void;
  onScopeChange: () => void;
}

export const AgentListHeader = observer(function AgentListHeader({
  onCreate,
  onScopeChange,
}: AgentListHeaderProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const { scope: selected, activeIds, archivedCount } = service.agents;
  const activeCount = activeIds.length;
  const scopeChange = usePersistCallback((value: string) => {
    if (value === 'active' || value === 'archived') {
      service.setAgentScope(value);
      onScopeChange();
    }
  });
  const scope = useMemo(
    () => ({
      value: selected,
      options: [
        { value: 'active', label: t('allAgentsCount', { count: activeCount }), icon: <Bot /> },
        {
          value: 'archived',
          label: t('archivedAgentsCount', { count: archivedCount }),
          icon: <Folder />,
        },
      ],
      onValueChange: scopeChange,
    }),
    [t, selected, activeCount, archivedCount],
  );
  return (
    <PageHeader
      title={selected === 'archived' ? t('archivedAgents') : t('allAgents')}
      icon={<Bot />}
      scope={scope}
      filters={
        <div className="mr-auto flex items-center gap-2">
          <AgentListControls />
        </div>
      }
      actions={
        <>
          <AgentListDisplay />
          <Tooltip content={t('createAgent')}>
            <Button aria-label={t('createAgent')} variant="ghost" size="icon-sm" onClick={onCreate}>
              <Plus />
            </Button>
          </Tooltip>
        </>
      }
    />
  );
});
