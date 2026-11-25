import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Check } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

interface AgentSettingsSaveStatusProps {
  agentId: string;
}

export const AgentSettingsSaveStatus = observer(function AgentSettingsSaveStatus({
  agentId,
}: AgentSettingsSaveStatusProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const edit = service.edit(agentId)?.autosave;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const subscription = service.onDidAutosave((id) => {
      if (id === agentId) {
        setSaved(true);
      }
    });
    return () => subscription.dispose();
  }, [service, agentId]);
  const hasChanges = edit && Object.keys(edit.input).length > 0;
  const saving = edit?.saving || edit?.pending;
  const confirmed = saved && !hasChanges && !edit?.error;

  return (
    <span
      role="status"
      className="inline-flex items-center gap-1 text-caption text-muted-foreground"
    >
      {saving
        ? t('saving')
        : confirmed && (
            <>
              <Check aria-hidden="true" size={14} />
              {t('saved')}
            </>
          )}
    </span>
  );
});
