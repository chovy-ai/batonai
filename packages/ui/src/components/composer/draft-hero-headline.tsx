import { memo } from 'react';
import { DraftHeroProjectHeading } from './draft-hero-project-heading';
import { DraftHeroProjectName } from './draft-hero-project-name';
import { DraftHeroProjectPicker } from './draft-hero-project-picker';

export interface DraftHeroProjectOption {
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly iconDataUrl?: string;
  readonly pinned?: boolean;
}

export interface DraftHeroHeadlineLabels {
  readonly buildInPrefix: string;
  readonly buildInSuffix: string;
  readonly buildInTemplate?: string;
  readonly fallbackHeading: string;
  readonly chooseProject: string;
  readonly chooseProjectToStartPrefix?: string;
  readonly chooseProjectToStartSuffix?: string;
  readonly searchProjects: string;
  readonly noProjects: string;
  readonly addProject: string;
  readonly addProjectToStartPrefix?: string;
  readonly addProjectToStartAction?: string;
  readonly addProjectToStartSuffix?: string;
  readonly pinProject?: string;
  readonly unpinProject?: string;
}

export interface DraftHeroHeadlineProps {
  readonly activeProject?: DraftHeroProjectOption;
  readonly projects: readonly DraftHeroProjectOption[];
  readonly labels: DraftHeroHeadlineLabels;
  readonly pinShortcutLabel?: string;
  readonly onSelectProject: (project: DraftHeroProjectOption) => void;
  readonly onAddProject: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
}

export const DraftHeroHeadline = memo(function DraftHeroHeadline({
  activeProject,
  projects,
  labels,
  pinShortcutLabel,
  onSelectProject,
  onAddProject,
  onTogglePinProject,
}: DraftHeroHeadlineProps) {
  if (projects.length === 0) {
    return (
      <div
        data-slot="draft-hero-headline"
        className="mx-auto flex w-full max-w-5xl flex-col items-center"
      >
        <h1 className="w-full text-center font-normal text-2xl text-foreground tracking-tight sm:text-3xl">
          <span>{labels.addProjectToStartPrefix ?? ''}</span>
          <button
            type="button"
            onClick={onAddProject}
            className="pointer-events-auto inline-flex min-w-0 max-w-full cursor-pointer items-baseline border-b border-dotted border-muted-foreground/35 align-baseline text-muted-foreground/75 transition-colors hover:border-muted-foreground/60 hover:text-foreground focus-visible:rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <DraftHeroProjectName
              value={labels.addProjectToStartAction ?? labels.addProject}
              singleLine
            />
          </button>
          <span>{labels.addProjectToStartSuffix ?? ''}</span>
        </h1>
      </div>
    );
  }

  const projectPicker = (
    <DraftHeroProjectPicker
      activeProject={activeProject}
      projects={projects}
      labels={labels}
      pinShortcutLabel={pinShortcutLabel}
      onSelectProject={onSelectProject}
      onAddProject={onAddProject}
      onTogglePinProject={onTogglePinProject}
    />
  );

  if (!activeProject) {
    return (
      <div
        data-slot="draft-hero-headline"
        className="mx-auto flex w-full max-w-5xl flex-col items-center"
      >
        <h1 className="w-full text-center font-normal text-2xl text-foreground tracking-tight sm:text-3xl">
          <span>{labels.chooseProjectToStartPrefix ?? ''}</span>
          {projectPicker}
          <span>{labels.chooseProjectToStartSuffix ?? ' to start'}</span>
        </h1>
      </div>
    );
  }

  const displayName = activeProject.title.trim() || labels.chooseProject;
  const headingTemplate =
    labels.buildInTemplate ?? `${labels.buildInPrefix} {project}${labels.buildInSuffix}`;

  return (
    <div
      data-slot="draft-hero-headline"
      className="mx-auto flex w-full max-w-5xl flex-col items-center"
    >
      <DraftHeroProjectHeading
        projectName={displayName}
        template={headingTemplate}
        fallbackHeading={labels.fallbackHeading}
      >
        {projectPicker}
      </DraftHeroProjectHeading>
    </div>
  );
});
