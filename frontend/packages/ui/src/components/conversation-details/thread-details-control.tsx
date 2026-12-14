import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { type ComponentProps, memo } from 'react';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import type { Button } from '../button/button';
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_ACTION_CLASS,
  THREAD_DETAILS_PANEL_META_ACTION_CLASS,
  THREAD_DETAILS_PANEL_ROW_CLASS,
  THREAD_DETAILS_PANEL_SELECT_ICON_CLASS,
  THREAD_DETAILS_PANEL_SELECT_LABEL_CLASS,
  THREAD_DETAILS_PANEL_SELECT_ROW_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS,
} from './thread-details-styles';

const PARTS = {
  row: THREAD_DETAILS_PANEL_ROW_CLASS,
  title: cn(
    THREAD_DETAILS_PANEL_ROW_CLASS,
    'h-auto min-h-8 items-start pt-1.5 pb-0 disabled:opacity-100 sm:h-auto [&>svg]:mt-px',
  ),
  select: THREAD_DETAILS_PANEL_SELECT_ROW_CLASS,
  primary: THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS,
  secondary: THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS,
  icon: THREAD_DETAILS_PANEL_ICON_ACTION_CLASS,
  meta: THREAD_DETAILS_PANEL_META_ACTION_CLASS,
} as const;

export type ThreadDetailsControlPart = keyof typeof PARTS;
export type ThreadDetailsControlTone = 'default' | 'muted' | 'primary' | 'destructive';

export interface ThreadDetailsControlProps extends ComponentProps<typeof Button> {
  readonly part?: ThreadDetailsControlPart;
  readonly multiline?: boolean;
  readonly tone?: ThreadDetailsControlTone;
}

export const ThreadDetailsControl = memo(function ThreadDetailsControl({
  part = 'row',
  multiline = false,
  tone = 'default',
  className,
  children,
  render,
  ...props
}: ThreadDetailsControlProps) {
  return useRender({
    defaultTagName: 'button',
    render,
    props: mergeProps<'button'>(
      {
        type: render ? undefined : 'button',
        className: cn(
          "relative inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap border outline-none transition-[box-shadow,scale] [&:not([aria-haspopup]):not(:disabled):not([aria-disabled=true])]:will-change-[scale] [&:active:not([aria-haspopup])]:scale-[0.97] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-full pointer-coarse:after:min-h-8 pointer-coarse:after:min-w-8 pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 disabled:pointer-events-none disabled:opacity-64 aria-disabled:cursor-not-allowed aria-disabled:opacity-64 [&_svg]:shrink-0",
          PARTS[part],
          multiline && 'h-auto min-h-8 py-1.5 disabled:opacity-100 sm:h-auto',
          tone === 'muted' && 'text-muted-foreground hover:text-foreground/80',
          tone === 'primary' &&
            'bg-foreground/4 text-foreground/80 hover:bg-foreground/8 hover:text-foreground data-pressed:bg-foreground/8 dark:bg-foreground/8 dark:hover:bg-foreground/12 dark:data-pressed:bg-foreground/12',
          tone === 'destructive' &&
            'text-destructive hover:text-destructive data-pressed:text-destructive',
          part === 'meta' &&
            (tone === 'primary' || tone === 'destructive') &&
            'h-5 focus-visible:ring-1 focus-visible:ring-offset-0',
          part === 'meta' &&
            tone === 'destructive' &&
            'bg-destructive/10 hover:bg-destructive/16 data-pressed:bg-destructive/16',
          className,
        ),
      },
      props,
      {
        children:
          part === 'select' ? (
            <>
              <span data-slot="select-label" className={THREAD_DETAILS_PANEL_SELECT_LABEL_CLASS}>
                {children}
              </span>
              <span data-slot="select-icon" className={THREAD_DETAILS_PANEL_SELECT_ICON_CLASS}>
                <ChevronDown aria-hidden className={THREAD_DETAILS_PANEL_CHEVRON_CLASS} />
              </span>
            </>
          ) : (
            children
          ),
      },
    ),
  });
});
