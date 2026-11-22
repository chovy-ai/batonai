import { usePersistCallback } from '@batonai/ui';
import { Switch } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';

interface AgentSkillSwitchProps {
  id: string;
  label: string;
  enabled: boolean;
  onToggle: (id: string, enabled: boolean) => Promise<void>;
}

export const AgentSkillSwitch = observer(function AgentSkillSwitch({
  id,
  label,
  enabled,
  onToggle,
}: AgentSkillSwitchProps) {
  const [pending, setPending] = useState(false);
  const toggle = usePersistCallback((next: boolean) => {
    setPending(true);
    void onToggle(id, next).finally(() => setPending(false));
  });
  return (
    <Switch aria-label={label} checked={enabled} onCheckedChange={toggle} disabled={pending} />
  );
});
