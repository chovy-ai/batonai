import { memo, type ReactNode } from 'react';
import { Undo2 } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface SettingsRowProps {
  readonly title: string;
  readonly description?: string;
  readonly control?: ReactNode;
  readonly resetLabel?: string;
  readonly onReset?: () => void;
  readonly children?: ReactNode;
  readonly className?: string;
}

export const SettingsRow = memo(function SettingsRow({
  title,
  description,
  control,
  resetLabel,
  onReset,
  children,
  className,
}: SettingsRowProps) {
  return (
    <div
      data-slot="settings-row"
      className={cn('@container/settings-row px-3 py-3 sm:px-4', className)}
    >
      <div className="flex flex-col gap-3 @min-[30rem]/settings-row:grid @min-[30rem]/settings-row:grid-cols-[minmax(0,1fr)_auto] @min-[30rem]/settings-row:items-center @min-[30rem]/settings-row:gap-8">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium text-foreground">{title}</span>
            {onReset && resetLabel ? (
              <SharedTooltipTrigger label={resetLabel} side="top">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={resetLabel}
                  onClick={onReset}
                  className="size-5 text-muted-foreground hover:text-foreground"
                >
                  <Undo2 className="size-3" />
                </Button>
              </SharedTooltipTrigger>
            ) : null}
          </div>
          {description ? (
            <p className="max-w-2xl text-pretty text-xs leading-normal text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {control ? (
          <div className="flex shrink-0 items-center gap-2 @min-[30rem]/settings-row:justify-end">
            {control}
          </div>
        ) : null}
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  );
});
