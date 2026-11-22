import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Switch } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService, type ListDisplay } from '../../agent/agent.interface';
import { skillColumnLabels, skillColumns } from './skill-list-design';

export const SkillListDisplayColumn = observer(function SkillListDisplayColumn({
  column,
}: {
  column: ListDisplay['skills']['columns'][number];
}) {
  const service = useService(IAgentService);
  const { display } = service.skills;
  const label = skillColumnLabels[column];
  const change = usePersistCallback((checked: boolean) => {
    const columns = skillColumns.filter((id) =>
      id === column ? checked : display.columns.includes(id),
    );
    service.setListDisplay('skills', { ...display, columns });
  });

  return (
    <div className="flex min-h-7 items-center justify-between gap-2 text-label">
      <span>{label}</span>
      <Switch
        aria-label={`显示${label}`}
        checked={display.columns.includes(column)}
        onCheckedChange={change}
      />
    </div>
  );
});
