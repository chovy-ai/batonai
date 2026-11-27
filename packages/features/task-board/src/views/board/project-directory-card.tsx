import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button } from '@batonai/ui/components';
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
      className={`flex flex-col gap-2 rounded-lg ring-shadow bg-card px-2.5 pt-2 ${supportsWorktree ? 'pb-3.5' : 'pb-3'}`}
    >
      <div className="flex h-4 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.25">
          {isGitRepo ? (
            <GitBranch size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          ) : (
            <Folder size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          )}
          <span className="truncate text-task-body leading-3.5 font-semibold text-foreground">
            {label}
          </span>
          <Badge
            variant={isGitRepo ? 'success' : 'secondary'}
            size="xs"
            className="h-4.25 shrink-0 px-2 py-0 text-task-badge leading-3"
          >
            {isGitRepo ? t('gitHeadBadge') : t('nonGitBadge')}
          </Badge>
        </div>
        {isGitRepo && (
          <Button
            size="inline"
            variant="ghost"
            aria-label={t('removeDirectory')}
            onClick={handleRemove}
          >
            <Trash size={12} aria-hidden="true" className="text-muted-foreground" />
          </Button>
        )}
      </div>

      <span className="-translate-y-0.5 truncate font-mono text-task-code leading-3.5 text-muted-foreground">
        {resource.path}
      </span>

      {supportsWorktree ? (
        <div className="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
          <Button
            size="segment"
            variant={resource.executionMode === 'worktree' ? 'outline' : 'subtle'}
            aria-pressed={resource.executionMode === 'worktree'}
            onClick={handleSelectWorktree}
          >
            <span
              className={resource.executionMode === 'worktree' ? 'font-semibold' : 'font-normal'}
            >
              {t('executionModeWorktreeShort')}
            </span>
          </Button>
          <Button
            size="segment"
            variant={resource.executionMode === 'in_place' ? 'outline' : 'subtle'}
            aria-pressed={resource.executionMode === 'in_place'}
            onClick={handleSelectInPlace}
          >
            <span
              className={resource.executionMode === 'in_place' ? 'font-semibold' : 'font-normal'}
            >
              {t('executionModeInPlaceShort')}
            </span>
          </Button>
        </div>
      ) : (
        <span className="-mt-0.5 inline-flex h-4.5 w-fit items-center rounded-sm bg-muted px-2 text-task-timer leading-3 font-medium text-subtle-foreground">
          {t('inPlaceOnlyNotice')}
        </span>
      )}
    </div>
  );
});
