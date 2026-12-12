import { formatShortcut, type ShortcutKey } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { FolderPlus } from '@batonai/ui/icons';
import { memo } from 'react';

export interface ProjectPickerEmptyProps {
  readonly title: string;
  readonly hint: string;
  readonly addFolderLabel: string;
  readonly addFolderShortcut: readonly ShortcutKey[];
  readonly noProjectLabel: string;
  readonly noProjectShortcut: readonly ShortcutKey[];
  readonly addingFolder: boolean;
  readonly onAddFolder: () => void;
  readonly onSelectNoProject: () => void;
}

export const ProjectPickerEmpty = memo(function ProjectPickerEmpty({
  title,
  hint,
  addFolderLabel,
  addFolderShortcut,
  noProjectLabel,
  noProjectShortcut,
  addingFolder,
  onAddFolder,
  onSelectNoProject,
}: ProjectPickerEmptyProps) {
  return (
    <div
      data-slot="project-picker-empty"
      className="grid min-h-32 place-content-center justify-items-center gap-1.5 py-5"
    >
      <p className="text-label font-semibold text-foreground">{title}</p>
      <p className="text-meta text-muted-foreground">{hint}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 [&>button]:h-7.5 [&>button]:rounded-md [&>button]:px-3 [&>button]:text-meta">
        <Button size="sm" onClick={onAddFolder} disabled={addingFolder}>
          <FolderPlus size={16} className="size-4" aria-hidden="true" />
          <span>{addFolderLabel}</span>
          <span className="ml-0.5 font-mono text-meta opacity-75">
            {formatShortcut(addFolderShortcut)}
          </span>
        </Button>
        <Button size="sm" variant="outline" onClick={onSelectNoProject}>
          <span>{noProjectLabel}</span>
          <span className="ml-0.5 font-mono text-meta text-muted-foreground">
            {formatShortcut(noProjectShortcut)}
          </span>
        </Button>
      </div>
    </div>
  );
});
