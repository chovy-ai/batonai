import { memo } from 'react';
import { FolderPlus } from '../../icons';
import { ComboboxItem } from '../combobox/combobox-item';
import { ProjectFavicon } from '../conversation-details/project-favicon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { DraftHeroHeadlineLabels, DraftHeroProjectOption } from './draft-hero-headline';
import { DraftHeroProjectName } from './draft-hero-project-name';
import { ProjectPinButton } from './project-pin-button';

export interface DraftHeroPickerRowItem {
  readonly value: string;
  readonly label: string;
}

export interface DraftHeroPickerItemProps {
  readonly item: DraftHeroPickerRowItem;
  readonly project?: DraftHeroProjectOption;
  readonly labels: DraftHeroHeadlineLabels;
  readonly pinShortcut: string;
  readonly onTogglePinProject?: (projectId: string) => void;
}

function resolvePinAction(project: DraftHeroProjectOption, labels: DraftHeroHeadlineLabels) {
  const template = project.pinned ? labels.unpinProject : labels.pinProject;
  const fallback = project.pinned ? `Unpin ${project.title}` : `Pin ${project.title}`;
  return template ? template.replace('{name}', project.title) : fallback;
}

export const DraftHeroPickerItem = memo(function DraftHeroPickerItem({
  item,
  project,
  labels,
  pinShortcut,
  onTogglePinProject,
}: DraftHeroPickerItemProps) {
  return (
    <ComboboxItem hideIndicator value={item}>
      {project ? (
        <ProjectFavicon
          title={project.title}
          iconDataUrl={project.iconDataUrl}
          className="size-4 shrink-0"
        />
      ) : (
        <FolderPlus className="size-4 shrink-0" />
      )}
      <SharedTooltipTrigger label={project ? project.path : item.label} side="right">
        <span className="min-w-0 flex-1 text-sm">
          <DraftHeroProjectName value={item.label} />
        </span>
      </SharedTooltipTrigger>
      {project && onTogglePinProject ? (
        <ProjectPinButton
          projectId={project.id}
          name={project.title}
          pinned={Boolean(project.pinned)}
          actionLabel={resolvePinAction(project, labels)}
          shortcutLabel={pinShortcut}
          onToggle={onTogglePinProject}
        />
      ) : null}
    </ComboboxItem>
  );
});
