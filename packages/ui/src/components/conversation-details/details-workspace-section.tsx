import { memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Folder } from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ANCHORED_COPY_TOAST_TIMEOUT_MS } from '../toast/anchored-copy-toast';
import { anchoredToastManager } from '../toast/toast-store';
import type { ConversationDetailsPanelLabels } from './conversation-details-types';
import { ThreadDetailsControl } from './thread-details-control';
import { ThreadDetailsSection } from './thread-details-section';
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from './thread-details-styles';

export interface DetailsWorkspaceSectionProps {
  readonly cwd: string;
  readonly labels: ConversationDetailsPanelLabels;
  readonly onOpenInEditor?: (cwd: string) => void;
}

export const DetailsWorkspaceSection = memo(function DetailsWorkspaceSection({
  cwd,
  labels,
  onOpenInEditor,
}: DetailsWorkspaceSectionProps) {
  const cwdButtonRef = useRef<HTMLButtonElement>(null);

  const handleCopyCwd = usePersistCallback(() => {
    if (!cwd) {
      return;
    }
    void navigator.clipboard?.writeText(cwd).then(() => {
      anchoredToastManager.add({
        title: labels.copiedPath ?? 'Copied path',
        type: 'success',
        timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
        positionerProps: cwdButtonRef.current ? { anchor: cwdButtonRef.current } : undefined,
      });
    });
  });

  const handleOpenInEditor = usePersistCallback(() => {
    if (cwd) {
      onOpenInEditor?.(cwd);
    }
  });

  return (
    <ThreadDetailsSection
      headingId="conversation-details-workspace"
      title={labels.workingDirectory}
      showHeading={false}
    >
      <div className="flex flex-col">
        <SharedTooltipTrigger
          label={cwd ? `${cwd} · ${labels.copyPath ?? 'Click to copy'}` : labels.workingDirectory}
          side="left"
        >
          <ThreadDetailsControl ref={cwdButtonRef} disabled={!cwd} onClick={handleCopyCwd}>
            <Folder aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
            <span className="min-w-0 flex-1 font-mono text-xs">
              <MiddleTruncate value={cwd || '—'} showTitle={false} variant="cap-aligned" />
            </span>
          </ThreadDetailsControl>
        </SharedTooltipTrigger>
        {cwd && onOpenInEditor ? (
          <ThreadDetailsControl onClick={handleOpenInEditor}>
            <ExternalLink aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
            <span className={THREAD_DETAILS_PANEL_LABEL_CLASS}>
              {labels.openInEditor ?? 'Open in Cursor'}
            </span>
          </ThreadDetailsControl>
        ) : null}
      </div>
    </ThreadDetailsSection>
  );
});
