import { cn } from '../../lib/cn';

/** Resource tabs retain the v26 74px / 50px primary tracks while longer labels can grow. */
export function tabStripStyle(
  segmented: boolean,
  underlineToolbar: boolean,
  fill: boolean,
  resource: boolean,
) {
  return cn(
    segmented
      ? 'inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-muted p-0.5'
      : 'baton-scrollbar flex overflow-x-auto overscroll-x-contain',
    !segmented && !underlineToolbar && 'ring-shadow-divider-bottom',
    underlineToolbar &&
      (fill ? 'min-w-0 flex-1 items-stretch gap-4' : 'min-w-0 flex-1 items-stretch gap-3.5'),
    resource && 'gap-0 [&>div:first-child]:min-w-18.5 [&>div:nth-child(2)]:min-w-12.5',
  );
}
