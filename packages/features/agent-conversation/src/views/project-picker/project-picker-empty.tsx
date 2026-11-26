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
      <p className="text-label font-medium text-muted-foreground">{title}</p>
      <p className="text-meta text-dim-foreground">{hint}</p>
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 [&>button]:h-7.5 [&>button]:rounded-md [&>button]:px-3 [&>button]:text-meta [&>button:last-child]:ring-shadow-control [&>button:last-child]:forced-colors:border [&>button:last-child]:forced-colors:border-control">
        <Button size="sm" onClick={onAddFolder} disabled={addingFolder}>
          <FolderPlus size={14} className="size-3.5" aria-hidden="true" />
          <span>{addFolderLabel}</span>
          <span className="ml-0.5 font-mono text-meta opacity-75">
            {formatShortcut(addFolderShortcut)}
          </span>
        </Button>
        <Button size="sm" variant="secondary" onClick={onSelectNoProject}>
          <span>{noProjectLabel}</span>
          <span className="ml-0.5 font-mono text-meta text-muted-foreground">
            {formatShortcut(noProjectShortcut)}
          </span>
        </Button>
      </div>
    </div>
  );
});
