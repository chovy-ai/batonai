import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Banner,
  Button,
  type DetailHeaderControls,
  DetailLayout,
  EmptyState,
  Spinner,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IAgentService } from '../../agent/agent.interface';
import { AgentChatList } from '../chat/agent-chat-list';
import { agentMessages } from '../i18n';
import { AgentSettingsDialog } from '../settings/agent-settings-dialog';
import { type AgentSettingsSection, useAgentSettings } from '../settings/use-agent-settings';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentAddSkillsDialog } from './agent-add-skills-dialog';
import { AgentCapabilityPreview } from './agent-capability-preview';
import { AgentDetailHeader } from './agent-detail-header';
import { AgentIdentity } from './agent-identity';
import { AgentInstructions } from './agent-instructions';
import { AgentPropertyPanel } from './agent-property-panel';
import { AgentSkillsSection } from './agent-skills-section';

interface AgentDetailPageProps {
  agentId: string;
  initialSettingsSection?: AgentSettingsSection;
  onOpenList: () => void;
  onDuplicate: (agentId: string) => void;
  onOpenSkill: (skillId: string) => void;
  onStartConversation?: () => void;
  onOpenChat?: (id: string) => void;
}

export const AgentDetailPage = observer(function AgentDetailPage({
  agentId,
  initialSettingsSection,
  onOpenList,
  onDuplicate,
  onOpenSkill,
  onStartConversation,
  onOpenChat,
}: AgentDetailPageProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const load = service.edit(agentId);
  const { section, changeSection } = useAgentSettings(agentId, initialSettingsSection);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const openSettings = usePersistCallback(() => changeSection('general'));
  const manage = usePersistCallback(() => changeSection('skills'));
  const closeSettings = usePersistCallback((next?: AgentSettingsSection) => changeSection(next));
  const add = usePersistCallback(() => {
    setSkillsOpen(true);
    if (service.skills.status !== 'ready') {
      void service.refreshList('skills');
    }
  });
  const closeSkills = usePersistCallback(() => setSkillsOpen(false));
  const duplicate = usePersistCallback(() => onDuplicate(agentId));
  const askArchive = usePersistCallback(() => setArchiveOpen(true));
  const archive = usePersistCallback(() => {
    setArchiving(true);
    void service
      .archive(agentId)
      .then(() => setArchiveOpen(false))
      .catch(reportedFailure)
      .finally(() => setArchiving(false));
  });
  const restore = usePersistCallback(() => void service.restore(agentId).catch(reportedFailure));
  const inspector = service.inspectorLayout;
  const changeInspectorOpen = usePersistCallback((open: boolean) =>
    service.setInspectorLayout({ open }),
  );
  const changeInspectorWidth = usePersistCallback((width: number) =>
    service.setInspectorLayout({ width }),
  );
  const header = useMemo(
    () =>
      ({ inspectorOpen, setInspectorOpen }: DetailHeaderControls) => (
        <AgentDetailHeader
          agentId={agentId}
          inspectorOpen={inspectorOpen}
          onInspectorOpenChange={setInspectorOpen}
          onOpenList={onOpenList}
          onSettings={openSettings}
          onDuplicate={duplicate}
          onStartConversation={onStartConversation}
          onArchive={askArchive}
        />
      ),
    [agentId, onOpenList, onStartConversation],
  );

  if (!agent) {
    return (
      <div className="flex h-full flex-col">
        <AgentDetailHeader
          agentId={agentId}
          inspectorOpen={false}
          onInspectorOpenChange={openSettings}
          onOpenList={onOpenList}
          onSettings={openSettings}
          onDuplicate={duplicate}
          onStartConversation={onStartConversation}
          onArchive={askArchive}
        />
        {load?.status === 'error' ? (
          <EmptyState
            title={t('openAgentFailed')}
            description={load.error?.message}
            action={<Button onClick={onOpenList}>{t('backToAgentList')}</Button>}
          />
        ) : (
          <div className="grid flex-1 place-items-center" role="status">
            <Spinner />
            <span className="sr-only">{t('loading')}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <DetailLayout
      header={header}
      headerPlacement="content"
      inspectorPadding="none"
      readingSpacing="roomy"
      defaultInspectorOpen={inspector.open}
      onInspectorOpenChange={changeInspectorOpen}
      inspectorWidth={inspector.width}
      onInspectorWidthChange={changeInspectorWidth}
      inspector={<AgentPropertyPanel agentId={agentId} onSettings={changeSection} />}
    >
      <div className="agent-config-surface grid gap-7.5 pt-0.5">
        <AgentIdentity agentId={agentId} />

        {agent.archivedAt && (
          <Banner
            title={t('archivedBanner')}
            action={
              <Button size="xs" variant="outline" onClick={restore}>
                {t('restore')}
              </Button>
            }
          />
        )}
        <AgentChatList agentId={agentId} onOpen={onOpenChat} onNew={onStartConversation} />
        <AgentInstructions agentId={agentId} />
        <AgentSkillsSection
          agentId={agentId}
          onManage={manage}
          onAdd={add}
          onOpenSkill={onOpenSkill}
        />
        <AgentCapabilityPreview agentId={agentId} onSettings={changeSection} />
      </div>
      {section && (
        <AgentSettingsDialog
          agentId={agentId}
          section={section}
          onSectionChange={closeSettings}
          onAddSkills={add}
        />
      )}
      {skillsOpen && !agent.archivedAt && (
        <AgentAddSkillsDialog agentId={agentId} onClose={closeSkills} />
      )}
      <AlertDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        onConfirm={archive}
        title={t('archiveAgentTitle')}
        description={t('archiveAgentDescription')}
        confirmLabel={t('archive')}
        busy={archiving}
      />
    </DetailLayout>
  );
});
