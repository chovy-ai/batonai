import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  Badge,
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
import { agentMessages } from '../i18n';
import { AgentSettingsDialog } from '../settings/agent-settings-dialog';
import { type AgentSettingsSection, useAgentSettings } from '../settings/use-agent-settings';
import { AgentAvatar } from '../shared/agent-avatar';
import { AgentAvatarDialog } from '../shared/agent-avatar-dialog';
import { reportedFailure } from '../shared/agent-presentation';
import { AgentAddSkillsDialog } from './agent-add-skills-dialog';
import { AgentDetailHeader } from './agent-detail-header';
import { AgentInstructions } from './agent-instructions';
import { AgentPropertyPanel } from './agent-property-panel';
import { AgentSkillsSection } from './agent-skills-section';

interface AgentDetailPageProps {
  agentId: string;
  onOpenList: () => void;
  onDuplicate: (agentId: string) => void;
  onOpenSkill: (skillId: string) => void;
}

export const AgentDetailPage = observer(function AgentDetailPage({
  agentId,
  onOpenList,
  onDuplicate,
  onOpenSkill,
}: AgentDetailPageProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const agent = service.agent(agentId);
  const load = service.edit(agentId);
  const { section, changeSection } = useAgentSettings(agentId);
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
          onArchive={askArchive}
        />
      ),
    [agentId, onOpenList],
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

  const avatar = <AgentAvatar agentId={agentId} size="detail" showStatus />;
  return (
    <DetailLayout
      header={header}
      readingSpacing="roomy"
      defaultInspectorOpen={inspector.open}
      onInspectorOpenChange={changeInspectorOpen}
      inspectorWidth={inspector.width}
      onInspectorWidthChange={changeInspectorWidth}
      inspector={<AgentPropertyPanel agentId={agentId} onSettings={openSettings} />}
    >
      <div className="grid gap-7">
        <header className="flex min-w-0 items-start gap-3">
          {agent.archivedAt ? (
            avatar
          ) : (
            <AgentAvatarDialog
              agentId={agentId}
              trigger={
                <Button variant="ghost" size="icon-lg" aria-label={t('changeAvatar')}>
                  {avatar}
                </Button>
              }
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-all text-title font-semibold">{agent.name}</h1>
              {agent.archivedAt && <Badge variant="secondary">{t('statusArchived')}</Badge>}
            </div>
            {agent.description && (
              <p className="mt-1 whitespace-pre-wrap text-label text-muted-foreground">
                {agent.description}
              </p>
            )}
          </div>
        </header>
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
        <AgentInstructions agentId={agentId} />
        <AgentSkillsSection
          agentId={agentId}
          onManage={manage}
          onAdd={add}
          onOpenSkill={onOpenSkill}
        />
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
