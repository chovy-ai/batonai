import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ChevronLeft, ChevronRight } from '../../icons';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';
import type { TabBarHistory as TabBarHistoryValue } from './tab-bar-types';

const backShortcut = ['Mod', '['] as const;
const forwardShortcut = ['Mod', ']'] as const;

interface TabBarHistoryProps {
  history: TabBarHistoryValue;
}

/** Back and forward for the current tab's own history. */
export const TabBarHistory = memo(function TabBarHistory({ history }: TabBarHistoryProps) {
  const t = useTranslator(uiMessages);
  return (
    <div data-slot="tab-bar-history" className="flex shrink-0 items-center gap-0.5">
      <Tooltip
        side="bottom"
        content={
          <span className="flex items-center gap-2">
            {t('back')} <Kbd keys={backShortcut} />
          </span>
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('back')}
          disabled={!history.canGoBack}
          onClick={history.onBack}
        >
          <ChevronLeft aria-hidden="true" />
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
          variant="ghost"
          size="icon-sm"
          aria-label={t('forward')}
          disabled={!history.canGoForward}
          onClick={history.onForward}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </Tooltip>
    </div>
  );
});
