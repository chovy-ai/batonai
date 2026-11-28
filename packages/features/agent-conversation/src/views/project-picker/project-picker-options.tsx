import { formatShortcut, type ShortcutKey } from '@batonai/ui';
import { Button, type CommandOption, ProjectIcon } from '@batonai/ui/components';
import { Check, FolderPlus, Pin } from '@batonai/ui/icons';
import type { MouseEvent, PointerEvent, ReactNode } from 'react';
import type { ProjectPickerItem } from './project-picker-items';

export interface BuildProjectPickerOptionsParams {
  readonly items: readonly ProjectPickerItem[];
  readonly groupHeading: string;
  readonly currentLabel: string;
  readonly localLabel: string;
  readonly noProjectShortcut: readonly ShortcutKey[];
  readonly pinLabelFor: (item: ProjectPickerItem) => string;
  readonly onPinPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  readonly onPinClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

function buildSubtitle(
  item: ProjectPickerItem,
  currentLabel: string,
  localLabel: string,
): string | undefined {
  if (item.isDefault) {
    return undefined;
  }
  const parts = [
    item.isCurrent ? currentLabel : undefined,
    localLabel,
    item.path || item.displayPath,
  ].filter((part): part is string => Boolean(part));
  return parts.join(' · ');
}

function buildShortcut(
  item: ProjectPickerItem,
  noProjectShortcut: readonly ShortcutKey[],
): CommandOption['shortcut'] {
  if (item.isDefault) {
    return noProjectShortcut;
  }
  return item.shortcutNumber !== undefined
    ? (['Mod', String(item.shortcutNumber)] as const)
    : undefined;
}

export function buildProjectPickerOptions({
  items,
  groupHeading,
  currentLabel,
  localLabel,
  noProjectShortcut,
  pinLabelFor,
  onPinPointerDown,
  onPinClick,
}: BuildProjectPickerOptionsParams): readonly CommandOption[] {
  return items.map((item) => ({
    value: item.value,
    label: item.title,
    description: buildSubtitle(item, currentLabel, localLabel),
    group: groupHeading,
    icon: (
      <ProjectIcon
        size="picker"
        isDefault={item.isDefault}
        monogram={item.monogram}
        iconDataUrl={item.iconDataUrl}
        colorKey={item.path}
      />
    ),
    shortcut: buildShortcut(item, noProjectShortcut),
    trailing: item.isDefault ? undefined : (
      <span className="inline-flex items-center gap-2.25">
        {item.isCurrent && <Check size={16} className="text-link" aria-hidden="true" />}
        <span
          data-slot="project-picker-pin"
          className={
            item.pinned
              ? 'group/pin inline-flex [&>button]:size-6.5'
              : 'group/pin inline-flex [&>button]:size-6.5 opacity-0 motion-safe:transition-opacity group-hover/command-item:opacity-100 group-data-[selected=true]/command-item:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100'
          }
        >
          <Button
            variant="subtle"
            size="icon-xs"
            data-project-id={item.id}
            data-pinned={item.pinned ? 'true' : 'false'}
            aria-label={pinLabelFor(item)}
            aria-pressed={item.pinned}
            onPointerDown={onPinPointerDown}
            onClick={onPinClick}
          >
            <span
              className={
                item.pinned
                  ? 'inline-flex text-subtle-foreground group-hover/pin:text-foreground'
                  : 'inline-flex text-dim-foreground group-hover/pin:text-foreground'
              }
            >
              <Pin
                size={16}
                className="size-4"
                weight={item.pinned ? 'fill' : undefined}
                aria-hidden="true"
              />
            </span>
          </Button>
        </span>
      </span>
    ),
  }));
}

export function renderProjectPickerListFooter({
  label,
  shortcut,
  disabled,
  onClick,
}: {
  readonly label: string;
  readonly shortcut: readonly ShortcutKey[];
  readonly disabled: boolean;
  readonly onClick: () => void;
}): ReactNode {
  return (
    <div
      data-slot="project-picker-add-folder"
      className="w-full [&>button]:w-full [&>button]:justify-between [&>button]:rounded-lg [&>button]:pr-3.5 [&>button]:pl-3.25 [&>button]:text-label [&>button]:font-normal [&>button]:text-subtle-foreground [&>button]:hover:text-foreground"
    >
      <Button variant="subtle" size="lg" disabled={disabled} onClick={onClick}>
        <span className="flex min-w-0 items-center gap-3.25">
          <span className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground">
            <FolderPlus size={16} className="size-4" aria-hidden="true" />
          </span>
          <span className="truncate">{label}</span>
        </span>
        <span className="min-w-6 shrink-0 text-right font-sans text-meta text-muted-foreground tabular-nums">
          {formatShortcut(shortcut)}
        </span>
      </Button>
    </div>
  );
}
