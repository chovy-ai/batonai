import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { Button } from '../button/button';
import {
  THREAD_DETAILS_PANEL_ICON_ACTION_CLASS,
  THREAD_DETAILS_PANEL_META_ACTION_CLASS,
  THREAD_DETAILS_PANEL_ROW_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_PRIMARY_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_SECONDARY_CLASS,
} from './thread-details-styles';

const PARTS = {
  row: THREAD_DETAILS_PANEL_ROW_CLASS,
  title: cn(
    THREAD_DETAILS_PANEL_ROW_CLASS,
    'h-auto min-h-8 items-start pt-1.5 pb-0 disabled:opacity-100 [&>svg]:mt-px',
  ),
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
          "relative inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap border outline-none transition-[box-shadow,scale] [&:not([aria-haspopup]):not(:disabled):not([aria-disabled=true])]:will-change-[scale] [&:active:not([aria-haspopup])]:scale-[0.97] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 disabled:pointer-events-none disabled:opacity-64 aria-disabled:cursor-not-allowed aria-disabled:opacity-64 [&_svg]:shrink-0",
          PARTS[part],
          multiline && 'h-auto min-h-8 py-1.5 disabled:opacity-100',
          tone === 'muted' && 'text-muted-foreground hover:text-foreground/80',
          tone === 'primary' &&
            'bg-foreground/5 text-foreground/85 hover:bg-foreground/10 hover:text-foreground',
          tone === 'destructive' &&
            'text-destructive hover:text-destructive data-pressed:text-destructive',
          part === 'meta' &&
            (tone === 'primary' || tone === 'destructive') &&
            'h-5 focus-visible:ring-1 focus-visible:ring-offset-0',
          part === 'meta' &&
            tone === 'destructive' &&
            'bg-destructive/10 hover:bg-destructive/15 data-pressed:bg-destructive/15',
          className,
        ),
      },
      props,
      { children },
    ),
  });
});
