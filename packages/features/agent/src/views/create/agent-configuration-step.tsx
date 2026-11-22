import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { SettingsSection, Textarea } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ChangeEvent } from 'react';
import { IAgentService } from '../../agent/agent.interface';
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
  const service = useService(IAgentService);
  const instructions = service.draft(draftKey)?.draft.input.instructions ?? '';
  const change = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    service.updateDraft(draftKey, { input: { instructions: event.currentTarget.value } });
  });
  return (
    <div className="grid gap-7">
      <h2 className="text-title font-medium">配置智能体</h2>
      <AgentProfile draftKey={draftKey} />
      <SettingsSection title="行为与能力" headingSize="compact">
        <div className="grid gap-2 p-4">
          <label htmlFor="agent-draft-instructions" className="text-label font-medium">
            指令
          </label>
          <Textarea
            id="agent-draft-instructions"
            value={instructions}
            onChange={change}
            rows={8}
            placeholder="写下这个智能体做什么、关注什么、要避开什么…"
          />
        </div>
        <AgentDraftSkills draftKey={draftKey} />
      </SettingsSection>
      <AgentDraftExecution draftKey={draftKey} onChangeProvider={onChangeProvider} />
    </div>
  );
});
