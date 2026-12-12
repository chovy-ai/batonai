import { useTranslator } from '@batonai/ui';
import { Button, ProjectIcon } from '@batonai/ui/components';
import { ChevronRight, Maximize2, X } from '@batonai/ui/icons';
import { memo } from 'react';
import type { Project } from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';
import { projectColorKey, projectMonogram } from './issue-format';

export interface CreateIssueHeaderProps {
  readonly project?: Project;
  readonly mode?: 'manual' | 'agent';
  readonly restoredDraft: boolean;
  readonly submitting: boolean;
  readonly onClose: () => void;
  readonly onToggleExpanded: () => void;
}

export const CreateIssueHeader = memo(function CreateIssueHeader({
  project,
  mode = 'manual',
  restoredDraft,
  submitting,
  onClose,
  onToggleExpanded,
}: CreateIssueHeaderProps) {
  const t = useTranslator(taskBoardMessages);

  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 pl-5 pr-3.5">
      <div className="flex min-w-0 items-center gap-1.5">
        {project && (
          <>
            <ProjectIcon
              size="compact"
              monogram={project.icon || projectMonogram(project.title)}
              colorKey={projectColorKey(project)}
            />
            <span className="-translate-y-px text-task-property text-muted-foreground">
              {project.title}
            </span>
            <ChevronRight size={12} aria-hidden="true" className="-ml-1.25 text-faint-foreground" />
          </>
        )}
        <span className="-ml-0.5 -translate-y-px text-task-property font-semibold text-foreground">
          {t(mode === 'manual' ? 'createManually' : 'createWithAgent')}
        </span>
        {restoredDraft && <span className="sr-only">{t('draftRestored')}</span>}
      </div>
      <div className="flex items-center gap-1">
        <Button
          size="icon-sm"
          variant="pill"
          aria-label={t('expandCreate')}
          disabled={submitting}
          onClick={onToggleExpanded}
        >
          <Maximize2
            size={15}
            strokeWidth={1.8}
            aria-hidden="true"
            className="size-3.75 text-muted-foreground"
          />
        </Button>
        <Button
          size="icon-sm"
          variant="subtle"
          disabled={submitting}
          aria-label={t('closePanel')}
          onClick={onClose}
        >
          <X size={15} strokeWidth={1.85} aria-hidden="true" className="size-3.75" />
        </Button>
      </div>
    </header>
  );
});
