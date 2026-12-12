import { useService } from '@batonai/bedrock/di/react';
import { SessionComposer, type SessionComposerSubmitPayload } from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { DraftHeroHeadline, type DraftHeroProjectOption } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { IConversationService } from '../conversation/conversation.interface';
import { ConversationContextStrip } from './conversation-context-strip';
import { conversationMessages } from './conversation-i18n';
import { ConversationModelControls } from './conversation-model-controls';

export interface ConversationDraftHeroProps {
  readonly sessionKey?: string;
  readonly projects: readonly DraftHeroProjectOption[];
  readonly onAddProject: () => void;
  readonly onSubmitDraft: (payload: SessionComposerSubmitPayload) => void;
}

export const ConversationDraftHero = observer(function ConversationDraftHero({
  sessionKey,
  projects,
  onAddProject,
  onSubmitDraft,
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
      fallbackHeading: t('welcomeTitle'),
      chooseProject: t('draftChooseProject'),
      searchProjects: t('draftSearchProjects'),
      noProjects: t('draftNoProjects'),
      addProject: t('draftAddProject'),
    }),
    [t],
  );

  const handleSelectProject = usePersistCallback((project: DraftHeroProjectOption) => {
    void conversation.setDirectory(project.path);
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 pb-16">
      <DraftHeroHeadline
        activeProject={activeProject}
        projects={projects}
        labels={labels}
        onSelectProject={handleSelectProject}
        onAddProject={onAddProject}
      />
      {sessionKey ? (
        <SessionComposer
          sessionKey={sessionKey}
          cwd={model.cwd}
          leadingControls={<ConversationModelControls />}
          contextStrip={<ConversationContextStrip />}
          onSubmitOverride={onSubmitDraft}
        />
      ) : null}
    </div>
  );
});
