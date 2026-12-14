import { type ChangeEvent, memo, type PointerEvent, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { File as FileIcon, Folder, Paperclip } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface ComposerAttachButtonProps {
  readonly label: string;
  readonly disabled?: boolean;
  readonly filesMenuLabel?: string;
  readonly folderMenuLabel?: string;
  readonly onSelectFiles: (files: readonly File[]) => void;
  /** When provided, opens a T3-style Files / Folder attachment menu instead of only the file picker. */
  readonly onPickFolder?: () => void;
}

const preventPointerFocus = (event: PointerEvent<HTMLButtonElement>) => {
  event.preventDefault();
};

export const ComposerAttachButton = memo(function ComposerAttachButton({
  label,
  disabled = false,
  filesMenuLabel = 'Files…',
  folderMenuLabel = 'Folder…',
  onSelectFiles,
  onPickFolder,
}: ComposerAttachButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleOpen = usePersistCallback(() => {
    inputRef.current?.click();
  });

  const handlePickFolder = usePersistCallback(() => {
    onPickFolder?.();
  });

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length > 0) {
      onSelectFiles(files);
    }
    event.target.value = '';
  });

  // The paperclip's visual weight sits in its upper loop; 1px down reads centered on the footer row.
  const icon = <Paperclip className="translate-y-px" aria-hidden />;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        disabled={disabled}
        className="hidden"
        onChange={handleChange}
      />
      {onPickFolder ? (
        <Menu>
          <SharedTooltipTrigger
            label={label}
            side="top"
            render={
              <MenuTrigger
                render={
                  <Button variant="ghost" size="icon-sm" disabled={disabled} aria-label={label} />
                }
              />
            }
          >
            {icon}
          </SharedTooltipTrigger>
          <MenuPopup align="start">
            <MenuItem onClick={handleOpen}>
              <FileIcon aria-hidden />
              <span>{filesMenuLabel}</span>
            </MenuItem>
            <MenuItem onClick={handlePickFolder}>
              <Folder aria-hidden />
              <span>{folderMenuLabel}</span>
            </MenuItem>
          </MenuPopup>
        </Menu>
      ) : (
        <SharedTooltipTrigger label={label} side="top">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label={label}
            onPointerDown={preventPointerFocus}
            onClick={handleOpen}
          >
            {icon}
          </Button>
        </SharedTooltipTrigger>
      )}
    </>
  );
});
