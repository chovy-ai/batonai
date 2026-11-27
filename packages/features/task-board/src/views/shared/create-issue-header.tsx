import { useTranslator } from '@batonai/ui';
import { AttentionDot, Badge, Button, ProjectIcon } from '@batonai/ui/components';
import { X } from '@batonai/ui/icons';
import { memo } from 'react';
import type { Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { projectColorKey, projectMonogram } from './issue-format';

export interface CreateIssueHeaderProps {
  readonly project?: Project;
  readonly restoredDraft: boolean;
  readonly submitting: boolean;
  readonly onClose: () => void;
}

export const CreateIssueHeader = memo(function CreateIssueHeader({
  project,
  restoredDraft,
  submitting,
  onClose,
}: CreateIssueHeaderProps) {
  const t = useTranslator(taskBoardMessages);

  return (
    <header className="flex items-center justify-between gap-2 px-5 pt-3.5 pb-1">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-caption font-medium text-muted-foreground">
          {t('createIssueTitle')}
        </span>
        {project && (
          <Badge variant="secondary" size="xs" className="gap-1.5 border-0">
            <ProjectIcon
              monogram={project.icon || projectMonogram(project.title)}
              colorKey={projectColorKey(project)}
              size="compact"
            />
            <span className="max-w-40 truncate">{project.title}</span>
          </Badge>
        )}
        {restoredDraft && (
          <span className="inline-flex items-center gap-1 text-micro text-muted-foreground">
            <AttentionDot tone="accent" />
            <span>{t('draftRestored')}</span>
          </span>
        )}
      </div>
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={submitting}
        aria-label={t('closePanel')}
        onClick={onClose}
      >
        <X size={16} aria-hidden="true" />
      </Button>
    </header>
  );
});
