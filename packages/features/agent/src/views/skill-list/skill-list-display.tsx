import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Popover, Select, Switch, Tooltip } from '@batonai/ui/components';
import { ArrowDown, ArrowUp, SlidersHorizontal } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import {
  isSkillSortField,
  skillColumnLabelKeys,
  skillColumns,
  skillSortFields,
} from './skill-list-design';
import { SkillListDisplayColumn } from './skill-list-display-column';

export const SkillListDisplay = observer(function SkillListDisplay() {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const { display } = service.skills;
  const descending = display.sort.direction === 'desc';
  const sortOptions = useMemo(
    () => skillSortFields.map((value) => ({ value, label: t(skillColumnLabelKeys[value]) })),
    [t],
  );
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
  const directionLabel = descending ? t('sortAscending') : t('sortDescending');

  return (
    <Popover
      label={t('displaySettings')}
      align="end"
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={t('displaySettings')}>
          <SlidersHorizontal />
        </Button>
      }
    >
      <div className="grid w-52 gap-3">
        <div className="grid gap-2">
          <p className="text-caption font-medium text-muted-foreground">{t('sort')}</p>
          <div className="flex items-center gap-2">
            <Select
              aria-label={t('sortField')}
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
        <div className="grid gap-2 ring-shadow-divider-top pt-3">
          <p className="text-caption font-medium text-muted-foreground">{t('visibleColumns')}</p>
          <div className="flex min-h-7 items-center justify-between gap-2 text-label">
            <span>{t('name')}</span>
            <Switch aria-label={t('showColumn', { column: t('name') })} checked disabled />
          </div>
          {skillColumns.map((column) => (
            <SkillListDisplayColumn key={column} column={column} />
          ))}
        </div>
      </div>
    </Popover>
  );
});
