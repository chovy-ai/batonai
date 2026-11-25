import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ClampedContent, ConversationMarkdown } from '@batonai/ui/components';
import { BookOpen, ChevronRight, FileText, Pencil, Plus, Users } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentService, mainSkillFile } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { AgentAvatar } from '../shared/agent-avatar';

interface SkillOverviewProps {
  skillId: string;
  onOpenFile: (path: string, edit?: boolean) => void;
  onAddFile: () => void;
  onAddToAgents: () => void;
  onOpenAgent: (agentId: string) => void;
}

export const SkillOverview = observer(function SkillOverview({
  skillId,
  onOpenFile,
  onAddFile,
  onAddToAgents,
  onOpenAgent,
}: SkillOverviewProps) {
  const t = useTranslator(agentMessages);
  const service = useService(IAgentService);
  const skill = service.skill(skillId)?.skill;
  const listed = service.skills.skills.get(skillId);
  const edit = usePersistCallback(() => onOpenFile(mainSkillFile, true));
  const openFile = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      onOpenFile(path);
    }
  });
  const openAgent = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.agentId;
    if (id) {
      onOpenAgent(id);
    }
  });
  if (!skill) {
    return null;
  }
  const agents = listed?.agents ?? [];

  return (
    <div className="grid gap-9 pb-12">
      <header className="flex min-w-0 items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-border bg-muted">
          <BookOpen size={20} className="text-muted-foreground" />
        </span>
        <div className="min-w-0">
          <h1 className="break-all text-title font-semibold">{skill.name}</h1>
          {skill.description && (
            <p className="mt-1 whitespace-pre-wrap text-label text-muted-foreground">
              {skill.description}
            </p>
          )}
        </div>
      </header>
      <section className="grid gap-2">
        <header className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-body font-medium">
            {t('skillContentHeading')}
            <code className="text-caption font-normal text-muted-foreground">{mainSkillFile}</code>
          </h2>
          <Button size="xs" variant="ghost" onClick={edit}>
            <Pencil />
            {t('edit')}
          </Button>
        </header>
        <ClampedContent height="document">
          {skill.content.trim() ? (
            <ConversationMarkdown text={skill.content} appearance="document" />
          ) : (
            <p className="text-caption text-muted-foreground">{t('noContentYet')}</p>
          )}
        </ClampedContent>
      </section>
      <section className="grid gap-2">
        <header className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-body font-medium">
            {t('skillFilesHeading')}
            <span className="text-caption font-normal text-muted-foreground">
              {skill.files.length}
            </span>
          </h2>
          <Button size="xs" variant="ghost" onClick={onAddFile}>
            <Plus />
            {t('add')}
          </Button>
        </header>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {skill.files.length ? (
            skill.files.map(({ path }) => (
              <li key={path} className="grid">
                <Button size="lg" variant="ghost" data-path={path} onClick={openFile}>
                  <span className="flex w-full min-w-0 items-center gap-2">
                    <FileText className="text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-left font-mono font-normal">
                      {path}
                    </span>
                    <ChevronRight className="text-muted-foreground" />
                  </span>
                </Button>
              </li>
            ))
          ) : (
            <li className="flex min-h-10 items-center gap-2 px-3 text-caption text-muted-foreground">
              <FileText size={14} /> {t('noAttachedFilesYet')}
            </li>
          )}
        </ul>
      </section>
      <section className="grid gap-2">
        <header className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-body font-medium">
            {t('skillUsedBy')}
            <span className="text-caption font-normal text-muted-foreground">{agents.length}</span>
          </h2>
          <Button size="xs" variant="ghost" onClick={onAddToAgents}>
            <Plus />
            {t('addToAgents')}
          </Button>
        </header>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {agents.length ? (
            agents.map(({ agentId, name }) => {
              const description = service.agent(agentId)?.description;
              return (
                <li key={agentId} className="grid">
                  <Button variant="ghost" size="lg" data-agent-id={agentId} onClick={openAgent}>
                    <span className="flex w-full min-w-0 items-center gap-2">
                      <AgentAvatar agentId={agentId} size="sm" />
                      <span className="grid min-w-0 flex-1 text-left">
                        <span className="truncate">{name}</span>
                        {description && (
                          <span className="truncate text-caption font-normal text-muted-foreground">
                            {description}
                          </span>
                        )}
                      </span>
                      <ChevronRight className="text-muted-foreground" />
                    </span>
                  </Button>
                </li>
              );
            })
          ) : (
            <li className="flex min-h-10 items-center gap-2 px-3 text-caption text-muted-foreground">
              <Users size={14} /> {t('notAssignedToAnyAgentYet')}
            </li>
          )}
        </ul>
      </section>
    </div>
  );
});
