import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { AvatarPicker, type AvatarPickerSelection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactElement, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { reportedFailure } from './agent-presentation';

interface AgentAvatarDialogProps {
  agentId?: string;
  draftKey?: string;
  trigger: ReactElement;
}

export const AgentAvatarDialog = observer(function AgentAvatarDialog({
  agentId,
  draftKey,
  trigger,
}: AgentAvatarDialogProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const [open, setOpen] = useState(false);
  const record = agentId
    ? service.agent(agentId)
    : draftKey
      ? service.draft(draftKey)?.draft.input
      : undefined;
  const avatar = record?.avatar ?? '';
  const onChange = usePersistCallback((selection: AvatarPickerSelection) => {
    const value =
      selection.kind === 'emoji' ? { emoji: selection.emoji } : { file: selection.file };
    const save = draftKey
      ? service.setDraftAvatar(draftKey, value)
      : agentId
        ? service.setAvatar(agentId, value)
        : undefined;
    void save?.catch(reportedFailure);
  });

  return (
    <AvatarPicker
      name={record?.name || t('agent')}
      src={service.avatarUrl(avatar)}
      emoji={avatar.startsWith('emoji:') ? avatar.slice(6) : undefined}
      open={open}
      onOpenChange={setOpen}
      onChange={onChange}
      trigger={trigger}
    />
  );
});
