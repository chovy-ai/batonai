import { memo } from 'react';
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
  return (
    <div data-slot="tab-bar-history" className="flex shrink-0 items-center gap-0.5">
      <Tooltip
        side="bottom"
        content={
          <span className="flex items-center gap-2">
            后退 <Kbd keys={backShortcut} />
          </span>
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="后退"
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
            前进 <Kbd keys={forwardShortcut} />
          </span>
        }
      >
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="前进"
          disabled={!history.canGoForward}
          onClick={history.onForward}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </Tooltip>
    </div>
  );
});
