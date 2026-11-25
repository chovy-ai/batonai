import { memo, type ReactNode, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ArrowLeft, ArrowRight } from '../../icons';
import { cn } from '../../lib/cn';
import { useAppShellContext } from '../app-shell/app-shell-context';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Tooltip } from '../tooltip/tooltip';

const backShortcut = ['Mod', '['] as const;
const forwardShortcut = ['Mod', ']'] as const;
const railWidthPx = 44;
const macInsetPx = 78;
const defaultInsetPx = 10;

export interface ShellTopBarHistory {
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
  readonly onBack: () => void;
  readonly onForward: () => void;
}

export interface ShellTopBarProps {
  /** Leading controls placed after the macOS traffic-light inset (e.g. sidebar toggle, project filter). */
  readonly leading?: ReactNode;
  /** Single-stack workspace history navigation controls. */
  readonly history?: ShellTopBarHistory;
  /** Optional secondary pane width in pixels to anchor history buttons against the vertical split seam. */
  readonly splitWidth?: number;
  /** Trailing area on the far right (e.g. abnormal-only daemon connection status). */
  readonly trailing?: ReactNode;
}

/**
 * Tabless desktop window top bar placed in `AppShell`'s `topBar` slot.
 * Keeps the center area draggable while grouping sidebar, scope, history, and status controls.
 */
export const ShellTopBar = memo(function ShellTopBar({
  leading,
  history,
  splitWidth,
  trailing,
}: ShellTopBarProps) {
  const t = useTranslator(uiMessages);
  const shell = useAppShellContext();
  const insetPx = shell?.titleBarInset === 'mac' ? macInsetPx : defaultInsetPx;
  const alignedStyle = useMemo(
    () =>
      splitWidth && !shell?.isCompact
        ? { width: Math.max(0, railWidthPx + 1 + splitWidth - insetPx) }
        : undefined,
    [insetPx, shell?.isCompact, splitWidth],
  );

  return (
    <div data-slot="shell-top-bar" className="flex h-full min-w-0 flex-1 items-center gap-2">
      <div
        data-slot="shell-top-bar-leading"
        style={alignedStyle}
        className={cn(
          'flex min-w-0 shrink-0 items-center gap-1',
          alignedStyle && 'justify-between pe-1.5',
        )}
      >
        {leading && <div className="flex min-w-0 items-center gap-1">{leading}</div>}
        {history && (
          <div data-slot="shell-top-bar-history" className="flex shrink-0 items-center gap-0.5">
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
                <ArrowLeft aria-hidden="true" />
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
                <ArrowRight aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>
        )}
      </div>
      {trailing && (
        <div
          data-slot="shell-top-bar-trailing"
          className="ms-auto flex shrink-0 items-center gap-1.5"
        >
          {trailing}
        </div>
      )}
    </div>
  );
});
