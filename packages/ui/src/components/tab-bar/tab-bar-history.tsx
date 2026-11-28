import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronLeft, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';
import type { TabBarHistory as TabBarHistoryValue } from './tab-bar-types';

const backShortcut = ['Mod', '['] as const;
const forwardShortcut = ['Mod', ']'] as const;

interface TabBarHistoryProps {
  history: TabBarHistoryValue;
  compact?: boolean;
  task?: boolean;
}

/** Back and forward for the current tab's own history. */
export const TabBarHistory = memo(function TabBarHistory({
  history,
  compact = false,
  task = false,
}: TabBarHistoryProps) {
  const t = useTranslator(uiMessages);
  return (
    <div
      data-slot="tab-bar-history"
      className={cn(
        'flex shrink-0 items-center gap-1',
        !compact && !task && 'relative -left-0.5 [&>button:last-child:disabled]:opacity-40',
        task && '[&>button:disabled]:opacity-40',
        compact &&
          'gap-0.5 pr-2.5 [&>button:first-child:disabled]:opacity-70 [&>button:last-child:disabled]:opacity-45',
      )}
    >
      <Tooltip
        side="bottom"
        content={
          <span className="flex items-center gap-2">
            {t('back')} <Kbd keys={backShortcut} />
          </span>
        }
      >
        <Button
          variant="subtle"
          size={compact ? 'icon-2xs' : 'icon-xs'}
          aria-label={t('back')}
          disabled={!history.canGoBack}
          onClick={history.onBack}
        >
          <ChevronLeft
            aria-hidden="true"
            className={compact ? undefined : 'size-4'}
            strokeWidth={compact ? 1.75 : undefined}
          />
        </Button>
      </Tooltip>
      <Tooltip
        side="bottom"
        content={
          <span className="flex items-center gap-2">
            {t('forward')} <Kbd keys={forwardShortcut} />
          </span>
        }
      >
        <Button
          variant="subtle"
          size={compact ? 'icon-2xs' : 'icon-xs'}
          aria-label={t('forward')}
          disabled={!history.canGoForward}
          onClick={history.onForward}
        >
          <ChevronRight
            aria-hidden="true"
            className={compact ? undefined : 'size-4'}
            strokeWidth={compact ? 1.75 : undefined}
          />
        </Button>
      </Tooltip>
    </div>
  );
});
