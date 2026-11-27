import { cn } from '../../lib/cn';
import { type FieldSize, fieldSizeStyle, fieldStyle } from '../shared/field-style';

export type SelectAppearance =
  | 'field'
  | 'toolbar'
  | 'heading'
  | 'directory'
  | 'tray'
  | 'pill'
  | 'inline'
  | 'actor';

export function selectTriggerClass(
  appearance: SelectAppearance,
  size: FieldSize,
  displayChevron: boolean,
  clearable: boolean,
): string {
  return cn(
    fieldStyle,
    appearance !== 'inline' && fieldSizeStyle[size],
    'flex items-center justify-between gap-2 text-left data-placeholder:text-muted-foreground [&>span]:truncate',
    appearance === 'field' && 'aria-expanded:bg-selection',
    appearance === 'toolbar' &&
      'w-auto max-w-full gap-1 rounded-md bg-transparent shadow-none px-1.5 text-caption text-muted-foreground hover:bg-selection hover:text-foreground aria-expanded:bg-selection',
    appearance === 'toolbar' && displayChevron && 'gap-1.5 pr-0',
    appearance === 'tray' &&
      'w-auto max-w-full gap-1.5 rounded-md bg-transparent px-2 text-caption text-muted-foreground hover:ring-shadow-divider hover:bg-tray-pill-active hover:text-foreground aria-expanded:ring-shadow-divider aria-expanded:bg-tray-pill-active aria-expanded:text-foreground max-sm:text-caption',
    appearance === 'pill' &&
      'h-7 w-auto max-w-full gap-1.5 rounded-(--baton-radius-stream-control) border-0 bg-(--baton-task-create-property-fill) px-2.25 text-task-property font-medium text-foreground ring-shadow-control hover:bg-muted aria-expanded:bg-selection [&>span]:inline-flex [&>span]:items-center',
    appearance === 'pill' && clearable && 'rounded-r-none pr-0 shadow-none',
    appearance === 'actor' &&
      'h-6.5 w-33 gap-1.5 rounded-md bg-muted px-2 text-task-property font-medium text-foreground ring-shadow-control dark:bg-(--baton-task-create-property-fill) [&>span]:inline-flex [&>span]:items-center',
    appearance === 'inline' &&
      'h-auto w-auto max-w-full gap-1 rounded-sm border-0 bg-transparent p-0 text-caption shadow-none [&>span]:inline-flex hover:opacity-85 aria-expanded:opacity-85',
    appearance === 'heading' &&
      'inline-flex h-auto w-auto max-w-full justify-center gap-0.5 rounded-none border-0 bg-transparent p-0 align-baseline text-heading font-medium disabled:bg-transparent',
    appearance === 'directory' &&
      'w-auto max-w-full gap-2 rounded-md border-0 bg-transparent px-2 text-caption text-muted-foreground hover:bg-selection aria-expanded:bg-selection max-sm:text-caption',
  );
}
