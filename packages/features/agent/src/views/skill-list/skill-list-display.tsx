import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, Popover, Select, Switch, Tooltip } from '@batonai/ui/components';
import { ArrowDown, ArrowUp, SlidersHorizontal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentService } from '../../agent/agent.interface';
import {
  isSkillSortField,
  skillColumnLabels,
  skillColumns,
  skillSortFields,
} from './skill-list-design';

import { SkillListDisplayColumn } from './skill-list-display-column';

const sortOptions = skillSortFields.map((value) => ({ value, label: skillColumnLabels[value] }));

export const SkillListDisplay = observer(function SkillListDisplay() {
  const service = useService(IAgentService);
  const { display } = service.skills;
  const descending = display.sort.direction === 'desc';
  const sortBy = usePersistCallback((field: string) => {
    if (isSkillSortField(field)) {
      service.setListDisplay('skills', { ...display, sort: { ...display.sort, field } });
    }
  });
  const reverse = usePersistCallback(() =>
    service.setListDisplay('skills', {
      ...display,
      sort: { ...display.sort, direction: descending ? 'asc' : 'desc' },
    }),
  );
  const directionLabel = descending ? '切换为升序' : '切换为降序';

  return (
    <Popover
      label="显示设置"
      align="end"
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label="显示设置">
          <SlidersHorizontal />
        </Button>
      }
    >
      <div className="grid w-52 gap-3">
        <div className="grid gap-2">
          <p className="text-caption font-medium text-muted-foreground">排序</p>
          <div className="flex items-center gap-2">
            <Select
              aria-label="排序字段"
              size="sm"
              options={sortOptions}
              value={display.sort.field}
              onValueChange={sortBy}
            />
            <Tooltip content={directionLabel}>
              <Button variant="ghost" size="icon-sm" aria-label={directionLabel} onClick={reverse}>
                {descending ? <ArrowDown /> : <ArrowUp />}
              </Button>
            </Tooltip>
          </div>
        </div>
        <div className="grid gap-2 border-t border-border pt-3">
          <p className="text-caption font-medium text-muted-foreground">显示列</p>
          <div className="flex min-h-7 items-center justify-between gap-2 text-label">
            <span>名称</span>
            <Switch aria-label="显示名称" checked disabled />
          </div>
          {skillColumns.map((column) => (
            <SkillListDisplayColumn key={column} column={column} />
          ))}
        </div>
      </div>
    </Popover>
  );
});
