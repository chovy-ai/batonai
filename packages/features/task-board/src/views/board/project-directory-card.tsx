import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, TaskPill } from '@batonai/ui/components';
import { Folder, GitBranch, Trash } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useState } from 'react';
import {
  type DirectoryProbe,
  ITaskBoardService,
  type ProjectExecutionMode,
  type ProjectResource,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

export interface ProjectDirectoryCardProps {
  readonly resource: ProjectResource;
  readonly onChangeMode: (resourceId: string, mode: ProjectExecutionMode) => void;
  readonly onRemove: (resourceId: string) => void;
}

function deriveDirectoryLabel(resource: ProjectResource): string {
  if (resource.label.trim()) {
    return resource.label.trim();
  }
  const normalized = resource.path.replaceAll('\\', '/').replace(/\/+$/, '');
  return normalized.split('/').pop() || resource.path;
}

export const ProjectDirectoryCard = observer(function ProjectDirectoryCard({
  resource,
  onChangeMode,
  onRemove,
}: ProjectDirectoryCardProps) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const [probe, setProbe] = useState<DirectoryProbe | undefined>();

  useEffect(() => {
    let active = true;
    void service
      .probeDirectory(resource.path)
      .then((result) => {
        if (active) {
          setProbe(result);
        }
      })
      .catch(() => {
        // Keep fallback inference when directory probe is unavailable.
      });
    return () => {
      active = false;
    };
  }, [resource.path, service]);

  const isGitRepo = probe ? probe.isGitRepo : resource.executionMode === 'worktree';
  const supportsWorktree = probe ? probe.supportsWorktree : isGitRepo;
  const label = deriveDirectoryLabel(resource);

  const handleSelectWorktree = usePersistCallback(() => {
    if (resource.executionMode !== 'worktree') {
      onChangeMode(resource.resourceId, 'worktree');
    }
  });

  const handleSelectInPlace = usePersistCallback(() => {
    if (resource.executionMode !== 'in_place') {
      onChangeMode(resource.resourceId, 'in_place');
    }
  });

  const handleRemove = usePersistCallback(() => {
    onRemove(resource.resourceId);
  });

  return (
    <div
      className={`flex flex-col gap-2 rounded-lg ring-shadow bg-card px-2.5 pt-2.5 pb-3.5 ${supportsWorktree ? 'h-27.5' : 'h-25'}`}
    >
      <div className="flex h-4 shrink-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {isGitRepo ? (
            <GitBranch
              size={15}
              strokeWidth={1.85}
              aria-hidden="true"
              className="-translate-y-(--baton-task-text-baseline-offset) shrink-0 text-subtle-foreground"
            />
          ) : (
            <Folder
              size={15}
              strokeWidth={1.8}
              aria-hidden="true"
              className="-translate-y-(--baton-task-text-baseline-offset) shrink-0 text-muted-foreground"
            />
          )}
          <span className="-translate-y-px truncate text-label leading-3.5 font-semibold text-foreground">
            {label}
          </span>
          <span className="ml-0.5 inline-flex -translate-y-(--baton-task-code-baseline-offset)">
            <TaskPill
              variant={isGitRepo ? 'success' : 'secondary'}
              size="directory"
              label={isGitRepo ? t('gitHeadBadge') : t('nonGitBadge')}
            />
          </span>
        </div>
        {
          <Button
            size="task-row"
            variant="ghost"
            aria-label={t('removeDirectory')}
            onClick={handleRemove}
          >
            <Trash
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className="size-3.5 -translate-y-px text-muted-foreground"
            />
          </Button>
        }
      </div>

      <span className="shrink-0 truncate font-mono text-task-property leading-4 text-muted-foreground">
        {resource.path}
      </span>

      {supportsWorktree ? (
        <div className="mt-1.5 grid shrink-0 grid-cols-2 rounded-md bg-muted p-0.5 ring-shadow-divider dark:bg-sidebar [&_button]:rounded-(--baton-radius-thumbnail) dark:[&_button[aria-pressed=true]]:bg-composer">
          <Button
            size="task-xs"
            variant={resource.executionMode === 'worktree' ? 'outline' : 'subtle'}
            aria-pressed={resource.executionMode === 'worktree'}
            onClick={handleSelectWorktree}
          >
            <span
              className={
                resource.executionMode === 'worktree'
                  ? '-translate-y-px font-semibold'
                  : '-translate-y-px font-normal'
              }
            >
              {t('executionModeWorktreeShort')}
            </span>
          </Button>
          <Button
            size="task-xs"
            variant={resource.executionMode === 'in_place' ? 'outline' : 'subtle'}
            aria-pressed={resource.executionMode === 'in_place'}
            onClick={handleSelectInPlace}
          >
            <span
              className={
                resource.executionMode === 'in_place'
                  ? '-translate-y-px font-semibold'
                  : '-translate-y-px font-normal'
              }
            >
              {t('executionModeInPlaceShort')}
            </span>
          </Button>
        </div>
      ) : (
        <span className="mt-1 inline-flex shrink-0">
          <TaskPill size="notice" label={t('inPlaceOnlyNotice')} />
        </span>
      )}
    </div>
  );
});
