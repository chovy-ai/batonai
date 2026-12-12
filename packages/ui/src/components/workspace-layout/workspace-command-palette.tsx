import { memo } from 'react';
import { CommandDialog } from '../command/command-dialog';
import { CommandDialogPopup } from '../command/command-dialog-popup';
import { CommandInput } from '../command/command-input';
import { CommandPanel } from '../command/command-panel';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';

export interface WorkspaceCommandPaletteProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly placeholder: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
}

export const WorkspaceCommandPalette = memo(function WorkspaceCommandPalette({
  open,
  onOpenChange,
  placeholder,
  emptyTitle,
  emptyDescription,
}: WorkspaceCommandPaletteProps) {
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandDialogPopup>
        <div data-slot="workspace-command-palette" className="flex flex-col">
          <CommandInput placeholder={placeholder} />
          <CommandPanel>
            <Empty className="py-10">
              <EmptyTitle>{emptyTitle}</EmptyTitle>
              <EmptyDescription>{emptyDescription}</EmptyDescription>
            </Empty>
          </CommandPanel>
        </div>
      </CommandDialogPopup>
    </CommandDialog>
  );
});
