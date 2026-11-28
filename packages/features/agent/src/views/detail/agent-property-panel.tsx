import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, CopyButton, PropertyList, PropertyRow } from '@batonai/ui/components';
import { ChevronRight, SlidersHorizontal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import type { AgentSettingsSection } from '../settings/use-agent-settings';
import { AgentExecutionField } from '../shared/agent-execution-field';
import { formatAgentShortDate } from '../shared/agent-presentation';
import { AgentStatusLabel } from '../shared/agent-status-label';
import { AgentConfigurationSummary } from './agent-configuration-summary';

interface AgentPropertyPanelProps {
  agentId: string;
  onSettings: (section: AgentSettingsSection) => void;
}

export const AgentPropertyPanel = observer(function AgentPropertyPanel({
  agentId,
  onSettings,
}: AgentPropertyPanelProps) {
  const t = useTranslator(agentMessages);
  const locale = useLocale();
  const agent = useService(IAgentService).agent(agentId);
  const openAll = usePersistCallback(() => onSettings('general'));
  return (
    <div className="agent-config-surface flex min-h-full flex-col pt-4">
      <h3 className="px-5 text-caption leading-4 font-semibold text-muted-foreground">
        {t('properties')}
      </h3>
      <div className="pt-3.5">
        <PropertyList density="compact">
          <PropertyRow
            density="inspector"
            label={t('status')}
            value={
              <span className="relative -top-px font-medium">
                <AgentStatusLabel agentId={agentId} />
              </span>
            }
          />
          <AgentExecutionField appearance="property" agentId={agentId} field="provider" />
          <AgentExecutionField appearance="property" agentId={agentId} field="model" />
          <AgentExecutionField appearance="property" agentId={agentId} field="reasoningEffort" />
          <AgentExecutionField appearance="property" agentId={agentId} field="serviceTier" />
          <AgentExecutionField appearance="property" agentId={agentId} field="permissionMode" />
          <PropertyRow
            density="inspector"
            label={t('createdAt')}
            value={
              <span className="text-muted-foreground">
                {agent ? formatAgentShortDate(agent.createdAt, locale) : '—'}
              </span>
            }
          />
        </PropertyList>
      </div>
      <div className="mt-4.75">
        <AgentConfigurationSummary agentId={agentId} onSettings={onSettings} />
      </div>
      <div className="mt-auto px-3.5 pt-8 pb-7">
        <Button variant="raised" size="settings-all" onClick={openAll}>
          <SlidersHorizontal />
          {t('openAllSettings')}
          <span className="ml-auto">
            <ChevronRight className="size-3 text-muted-foreground" />
          </span>
        </Button>
        <div className="mx-1.5 mt-4.5 h-px ring-shadow-top" />
        <div className="relative -top-0.5 mt-2.5 flex items-end justify-between gap-2 px-1.5">
          <div className="min-w-0">
            <p className="relative top-0.75 text-task-chip text-faint-foreground">
              {t('agentIdLabel')}
            </p>
            <p className="mt-1 truncate font-mono text-caption text-muted-foreground">{agentId}</p>
          </div>
          <span className="relative -top-0.5 left-1">
            <CopyButton value={agentId} text={t('copy')} size="compact-copy" variant="soft" />
          </span>
        </div>
      </div>
    </div>
  );
});
