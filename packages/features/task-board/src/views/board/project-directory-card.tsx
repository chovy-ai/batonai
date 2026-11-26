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
    <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {isGitRepo ? (
            <GitBranch size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          ) : (
            <Folder size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          )}
          <span className="truncate text-caption font-semibold text-foreground">{label}</span>
          <Badge variant={isGitRepo ? 'success' : 'secondary'} size="xs" className="shrink-0">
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

      <span className="truncate font-mono text-micro text-muted-foreground">{resource.path}</span>

      {supportsWorktree ? (
        <div className="grid grid-cols-2 gap-0.5 rounded-md bg-sidebar p-0.5">
          <Button
            size="xs"
            variant={resource.executionMode === 'worktree' ? 'outline' : 'subtle'}
            aria-pressed={resource.executionMode === 'worktree'}
            onClick={handleSelectWorktree}
          >
            <span className="text-micro">{t('executionModeWorktreeShort')}</span>
          </Button>
          <Button
            size="xs"
            variant={resource.executionMode === 'in_place' ? 'outline' : 'subtle'}
            aria-pressed={resource.executionMode === 'in_place'}
            onClick={handleSelectInPlace}
          >
            <span className="text-micro">{t('executionModeInPlaceShort')}</span>
          </Button>
        </div>
      ) : (
        <span className="w-fit rounded-md bg-sidebar px-2.5 py-1 text-micro text-muted-foreground">
          {t('inPlaceOnlyNotice')}
        </span>
      )}
    </div>
  );
});
