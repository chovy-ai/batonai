import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  type DraftHeroProjectOption,
  Input,
  type PermissionModeChoice,
  PermissionModePicker,
  Popover,
  PopoverPopup,
  PopoverTrigger,
  Separator,
  SharedTooltipTrigger,
} from '@batonai/ui/components';
import { Check, Folder, FolderPlus, Gauge, HostMachineIcon } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, type MouseEvent, useMemo, useState } from 'react';
import { IConversationService } from '../conversation';
import { conversationMessages } from './conversation-i18n';
import { formatContextUsage } from './conversation-sidebar-format';

export interface ConversationContextStripProps {
  readonly environmentLabel?: string;
  readonly projects?: readonly DraftHeroProjectOption[];
  readonly onAddProject?: () => void;
}

const EMPTY_PROJECTS: readonly DraftHeroProjectOption[] = [];

export const ConversationContextStrip = observer(function ConversationContextStrip({
  environmentLabel,
  projects = EMPTY_PROJECTS,
  onAddProject,
}: ConversationContextStripProps) {
  const conversation = useService(IConversationService);
  const t = useTranslator(conversationMessages);
  const { model } = conversation;
  const [dirOpen, setDirOpen] = useState(false);
  const [query, setQuery] = useState('');

  const permissionLabels = useMemo(
    () => ({
      permissionMode: t('permissionMode'),
      permissionDefault: t('permissionDefault'),
      permissionAuto: t('permissionAuto'),
      permissionFullAccess: t('permissionFullAccess'),
    }),
    [t],
  );
  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? projects.filter((p) => `${p.title} ${p.path}`.toLowerCase().includes(q)) : projects;
  }, [projects, query]);
  const activeProject = projects.find((p) => p.path === model.cwd);

  const handlePermission = usePersistCallback(
    (m: PermissionModeChoice) => void conversation.setPermissionMode(m),
  );
  const handleSearchChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) =>
    setQuery(e.target.value),
  );
  const handleSelectPathClick = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const path = e.currentTarget.dataset.projectPath;
    if (path) {
      setDirOpen(false);
      setQuery('');
      void conversation.setDirectory(path);
    }
  });
  const handleAddProject = usePersistCallback(() => {
    setDirOpen(false);
    onAddProject?.();
  });

  const usage = formatContextUsage(
    model.usage?.context?.usedTokens,
    model.usage?.context?.limitTokens,
  );
  const dirLabel = activeProject?.title ?? model.cwd;
  const dirClass = activeProject ? 'truncate text-xs' : 'truncate font-mono text-xs';
  const showDirectory = projects.length > 0 || Boolean(onAddProject) || Boolean(model.cwd);

  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {environmentLabel ? (
          <>
            <span
              data-slot="context-environment-label"
              className="inline-flex h-6 min-w-0 max-w-44 items-center gap-1 rounded-lg px-1.75 text-xs font-normal text-foreground/70 dark:text-muted-foreground"
            >
              <HostMachineIcon label={environmentLabel} className="size-3 shrink-0" />
              <span className="truncate">{environmentLabel}</span>
            </span>
            {showDirectory ? <Separator orientation="vertical" className="mx-0.5 h-3.5!" /> : null}
          </>
        ) : null}
        {projects.length > 0 || onAddProject ? (
          <Popover open={dirOpen} onOpenChange={setDirOpen}>
            <SharedTooltipTrigger label={model.cwd || t('draftChooseProject')} side="top">
              <PopoverTrigger
                render={
                  <Button
                    variant="ghost"
                    size="xs"
                    data-slot="context-directory-trigger"
                    className="h-6 max-w-64 gap-1 rounded-lg px-1.75 font-normal text-foreground/70 hover:text-foreground dark:text-muted-foreground [&_svg]:mx-0"
                  >
                    <Folder className="size-3 shrink-0" aria-hidden />
                    <span className={dirClass}>{dirLabel || t('draftChooseProject')}</span>
                  </Button>
                }
              />
            </SharedTooltipTrigger>
            <PopoverPopup align="start" side="top" padding="compact" width="sm">
              <div className="flex flex-col gap-1.5">
                {projects.length > 3 ? (
                  <Input
                    size="sm"
                    value={query}
                    onChange={handleSearchChange}
                    placeholder={t('draftSearchProjects')}
                    aria-label={t('draftSearchProjects')}
                  />
                ) : null}
                <div className="flex max-h-52 flex-col gap-0.5 overflow-y-auto">
                  {filteredProjects.length === 0 ? (
                    <div className="px-2 py-2 text-xs text-muted-foreground">
                      {t('draftNoProjects')}
                    </div>
                  ) : (
                    filteredProjects.map((project) => (
                      <Button
                        key={project.id}
                        variant="ghost"
                        size="sm"
                        data-project-path={project.path}
                        onClick={handleSelectPathClick}
                        className="h-auto w-full justify-start gap-2 px-2 py-1.5 text-left"
                      >
                        <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                          {project.title}
                        </span>
                        {project.path === model.cwd ? (
                          <Check className="size-3.5 shrink-0" aria-hidden />
                        ) : null}
                      </Button>
                    ))
                  )}
                </div>
                {onAddProject ? (
                  <div className="border-t border-border/70 pt-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleAddProject}
                      className="w-full justify-start gap-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <FolderPlus className="size-3.5 shrink-0" aria-hidden />
                      <span>{t('draftAddProject')}</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            </PopoverPopup>
          </Popover>
        ) : model.cwd ? (
          <div className="flex min-w-0 items-center gap-1 px-1.75">
            <Folder className="size-3 shrink-0 opacity-75" aria-hidden />
            <span className="truncate font-mono">{model.cwd}</span>
          </div>
        ) : null}
      </div>
      <div className="ms-auto flex shrink-0 items-center gap-1.5">
        {usage ? (
          <SharedTooltipTrigger label={`${t('usage')}: ${usage.detail}`} side="top">
            <span
              data-slot="context-usage-indicator"
              className={`inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-xs tabular-nums ${usage.toneClass}`}
            >
              <Gauge className="size-3 shrink-0 opacity-75" aria-hidden />
              <span>{usage.compact}</span>
            </span>
          </SharedTooltipTrigger>
        ) : null}
        <PermissionModePicker
          value={model.settings.permissionMode}
          labels={permissionLabels}
          onChange={handlePermission}
        />
      </div>
    </>
  );
});
