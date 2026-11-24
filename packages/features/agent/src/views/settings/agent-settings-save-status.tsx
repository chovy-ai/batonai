import { useService } from '@batonai/bedrock/di/react';
import { Check } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';

interface AgentSettingsSaveStatusProps {
  agentId: string;
}

export const AgentSettingsSaveStatus = observer(function AgentSettingsSaveStatus({
  agentId,
}: AgentSettingsSaveStatusProps) {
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
        ? '保存中…'
        : confirmed && (
            <>
              <Check aria-hidden="true" size={14} />
              已保存
            </>
          )}
    </span>
  );
});
