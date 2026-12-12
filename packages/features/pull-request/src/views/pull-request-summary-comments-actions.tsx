import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuTrigger,
} from '@batonai/ui/components';
import { ArrowDownUp, ListFilter } from '@batonai/ui/icons';
import { memo } from 'react';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestSummaryCommentsActionsProps {
  readonly showBots: boolean;
  readonly showResolved: boolean;
  readonly filteredOutCount: number;
  readonly order: 'newest' | 'oldest';
  readonly onShowBotsChange: (checked: boolean) => void;
  readonly onShowResolvedChange: (checked: boolean) => void;
  readonly onToggleOrder: () => void;
}

export const PullRequestSummaryCommentsActions = memo(function PullRequestSummaryCommentsActions({
  showBots,
  showResolved,
  filteredOutCount,
  order,
  onShowBotsChange,
  onShowResolvedChange,
  onToggleOrder,
}: PullRequestSummaryCommentsActionsProps) {
  const t = useTranslator(pullRequestMessages);

  const handleBotsChange = usePersistCallback((checked: boolean) => {
    onShowBotsChange(checked);
  });

  const handleResolvedChange = usePersistCallback((checked: boolean) => {
    onShowResolvedChange(checked);
  });

  const filterVisibleText =
    filteredOutCount > 0
      ? t('filterCommentsHidden', { count: filteredOutCount })
      : t('filtersButton');

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Menu>
        <MenuTrigger
          render={<Button size="xs" variant="ghost-muted" />}
          aria-label={`${t('filterCommentsAria')}: ${filterVisibleText}`}
        >
          <ListFilter aria-hidden className="size-3" />
          <span>{filterVisibleText}</span>
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuGroup>
            <MenuGroupLabel>{t('filterCommentsShow')}</MenuGroupLabel>
            <MenuCheckboxItem
              checked={showBots}
              closeOnClick={false}
              onCheckedChange={handleBotsChange}
            >
              {t('filterBotComments')}
            </MenuCheckboxItem>
            <MenuCheckboxItem
              checked={showResolved}
              closeOnClick={false}
              onCheckedChange={handleResolvedChange}
            >
              {t('filterResolvedOrDismissed')}
            </MenuCheckboxItem>
          </MenuGroup>
        </MenuPopup>
      </Menu>
      <Button
        size="xs"
        variant="ghost-muted"
        aria-label={order === 'newest' ? t('commentsShowOldestAria') : t('commentsShowNewestAria')}
        onClick={onToggleOrder}
      >
        <ArrowDownUp aria-hidden className="size-3" />
        <span>{order === 'newest' ? t('timelineNewestFirst') : t('timelineOldestFirst')}</span>
      </Button>
    </div>
  );
});
