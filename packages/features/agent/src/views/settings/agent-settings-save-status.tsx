import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Badge } from '@batonai/ui/components';
import { CircleAlert, CircleCheck, LoaderCircle } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';

export const AgentSettingsSaveStatus = observer(function AgentSettingsSaveStatus({
  agentId,
}: {
  agentId: string;
}) {
  const t = useTranslator(agentMessages);
  const edit = useService(IAgentService).edit(agentId)?.autosave;
  const saving = edit?.saving || edit?.pending;
  const failed = Boolean(edit?.error || Object.keys(edit?.errors ?? {}).length);
  const Icon = failed ? CircleAlert : saving ? LoaderCircle : CircleCheck;
  return (
    <span role="status" className="relative top-px">
      <Badge
        size="pill"
        className="gap-1.5"
        variant={failed ? 'destructive' : saving ? 'soft' : 'success'}
      >
        <Icon size={13} />
        {failed ? t('saveFailed') : saving ? t('saving') : t('saved')}
      </Badge>
    </span>
  );
});
