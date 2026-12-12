import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { SettingsSection, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ChangeEvent } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentProfile } from '../shared/agent-profile';
import { AgentDraftExecution } from './agent-draft-execution';
import { AgentDraftSkills } from './agent-draft-skills';

interface AgentConfigurationStepProps {
  draftKey: string;
  onChangeProvider: () => void;
}

export const AgentConfigurationStep = observer(function AgentConfigurationStep({
  draftKey,
  onChangeProvider,
}: AgentConfigurationStepProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const instructions = service.draft(draftKey)?.draft.input.instructions ?? '';
  const change = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    service.updateDraft(draftKey, { input: { instructions: event.currentTarget.value } });
  });
  return (
    <div className="grid gap-7">
      <h2 className="text-title font-medium">{t('configureAgentTitle')}</h2>
      <AgentProfile draftKey={draftKey} />
      <SettingsSection title={t('behaviorAndCapabilities')} headingSize="compact">
        <div className="grid gap-2 p-4">
          <label htmlFor="agent-draft-instructions" className="text-label font-medium">
            {t('instructions')}
          </label>
          <Textarea
            id="agent-draft-instructions"
            value={instructions}
            onChange={change}
            rows={8}
            placeholder={t('instructionsCreatePlaceholder')}
          />
        </div>
        <AgentDraftSkills draftKey={draftKey} />
      </SettingsSection>
      <AgentDraftExecution draftKey={draftKey} onChangeProvider={onChangeProvider} />
    </div>
  );
});
