import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SettingsSection } from '@batonai/ui/components';
import { Archive, Plus, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useState } from 'react';
import { AGENT_ROUTER_ID, ISettingsService } from '../settings/contract/settings.interface';
import { SettingsAgentCreateForm } from './settings-agent-create-form';
import { settingsMessages } from './settings-i18n';

export const SettingsAgentWorkersSection = observer(function SettingsAgentWorkersSection() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const [creating, setCreating] = useState(false);

  const { agents, archivedAgents, skills, agentsMutating } = settings.model;
  const workers = agents.filter((item) => item.agentId !== AGENT_ROUTER_ID);

  const handleToggleCreate = usePersistCallback(() => {
    setCreating((prev) => !prev);
  });
  const handleCloseCreate = usePersistCallback(() => {
    setCreating(false);
  });
  const handleArchiveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const agentId = event.currentTarget.dataset.agentId;
    if (agentId) {
      void settings.archiveAgent(agentId);
    }
  });
  const handleRestoreClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const agentId = event.currentTarget.dataset.agentId;
    if (agentId) {
      void settings.restoreAgent(agentId);
    }
  });
  const handleToggleSkillClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const agentId = event.currentTarget.dataset.agentId;
    const skillId = event.currentTarget.dataset.skillId;
    if (!agentId || !skillId) {
      return;
    }
    const worker = workers.find((item) => item.agentId === agentId);
    if (!worker) {
      return;
    }
    const current = worker.skills.map((s) => s.skillId);
    const next = current.includes(skillId)
      ? current.filter((id) => id !== skillId)
      : [...current, skillId];
    void settings.setAgentSkills(agentId, next);
  });

  return (
    <>
      <SettingsSection
        title={t('agentsWorkersSection')}
        action={
          <Button size="xs" variant="outline" onClick={handleToggleCreate}>
            <Plus className="size-3.5" aria-hidden />
            <span>{t('agentsCreate')}</span>
          </Button>
        }
      >
        {creating ? <SettingsAgentCreateForm onClose={handleCloseCreate} /> : null}

        {workers.length === 0 ? (
          <div className="px-4 py-6 text-sm text-muted-foreground">{t('agentsEmpty')}</div>
        ) : (
          <div className="divide-y divide-border/60">
            {workers.map((worker) => {
              const attachedIds = worker.skills.map((s) => s.skillId);
              return (
                <div key={worker.agentId} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{worker.name}</span>
                        {worker.provider ? (
                          <Badge variant="secondary" size="sm">
                            {worker.provider}
                          </Badge>
                        ) : null}
                        {worker.model ? (
                          <span className="font-mono text-2xs text-muted-foreground">
                            {worker.model}
                          </span>
                        ) : null}
                      </div>
                      {worker.description ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">{worker.description}</p>
                      ) : null}
                    </div>
                    <Button
                      size="xs"
                      variant="ghost"
                      data-agent-id={worker.agentId}
                      disabled={agentsMutating}
                      onClick={handleArchiveClick}
                    >
                      <Archive className="size-3.5" aria-hidden />
                      <span>{t('agentsArchive')}</span>
                    </Button>
                  </div>
                  {skills.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-2xs text-muted-foreground">
                        {`${t('agentsSkillsLabel')}:`}
                      </span>
                      {skills.map((item) => {
                        const attached = attachedIds.includes(item.skill.skillId);
                        return (
                          <Button
                            key={item.skill.skillId}
                            size="xs"
                            variant={attached ? 'default' : 'outline'}
                            data-agent-id={worker.agentId}
                            data-skill-id={item.skill.skillId}
                            disabled={agentsMutating}
                            onClick={handleToggleSkillClick}
                          >
                            {item.skill.name}
                          </Button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </SettingsSection>

      {archivedAgents.length > 0 ? (
        <SettingsSection title={t('agentsArchivedSection')}>
          <div className="divide-y divide-border/60">
            {archivedAgents.map((worker) => (
              <div
                key={worker.agentId}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-muted-foreground">
                    {worker.name}
                  </div>
                  {worker.description ? (
                    <div className="truncate text-xs text-muted-foreground">
                      {worker.description}
                    </div>
                  ) : null}
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  data-agent-id={worker.agentId}
                  disabled={agentsMutating}
                  onClick={handleRestoreClick}
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  <span>{t('agentsRestore')}</span>
                </Button>
              </div>
            ))}
          </div>
        </SettingsSection>
      ) : null}
    </>
  );
});
