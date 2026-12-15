import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DraftHeroHeadline, type DraftHeroProjectOption } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { IConversationService } from '../conversation';
import { conversationMessages } from './conversation-i18n';

export interface ConversationDraftHeroProps {
  readonly projects: readonly DraftHeroProjectOption[];
  readonly onAddProject: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
}

export const ConversationDraftHero = observer(function ConversationDraftHero({
  projects,
  onAddProject,
  onTogglePinProject,
}: ConversationDraftHeroProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;

  const activeProject = useMemo(
    () => projects.find((item) => item.path === model.cwd) ?? projects[0],
    [model.cwd, projects],
  );

  useEffect(() => {
    if (!model.cwd && activeProject?.path) {
      void conversation.setDirectory(activeProject.path);
    }
  }, [activeProject?.path, conversation, model.cwd]);

  const labels = useMemo(
    () => ({
      buildInPrefix: t('draftBuildInPrefix'),
      buildInSuffix: t('draftBuildInSuffix'),
      buildInTemplate: t('welcomeTitleInProject'),
      fallbackHeading: t('welcomeTitle'),
      chooseProject: t('draftChooseProject'),
      chooseProjectToStartPrefix: t('draftChooseProjectPrefix'),
      chooseProjectToStartSuffix: t('draftChooseProjectSuffix'),
      searchProjects: t('draftSearchProjects'),
      noProjects: t('draftNoProjects'),
      addProject: t('draftAddProject'),
      addProjectToStartPrefix: t('draftAddProjectPrefix'),
      addProjectToStartAction: t('draftAddProjectAction'),
      addProjectToStartSuffix: t('draftAddProjectSuffix'),
      pinProject: t('draftPinProject'),
      unpinProject: t('draftUnpinProject'),
    }),
    [t],
  );

  const handleSelectProject = usePersistCallback((project: DraftHeroProjectOption) => {
    void conversation.setDirectory(project.path);
  });

  if (projects.length === 0) {
    return (
      <div className="mx-auto w-full max-w-2xl pb-2 text-center">
        <h1 className="font-normal text-2xl text-foreground tracking-tight sm:text-3xl">
          {t('welcomeTitle')}
        </h1>
      </div>
    );
  }

  return (
    <DraftHeroHeadline
      activeProject={activeProject}
      projects={projects}
      labels={labels}
      onSelectProject={handleSelectProject}
      onAddProject={onAddProject}
      onTogglePinProject={onTogglePinProject}
    />
  );
});
