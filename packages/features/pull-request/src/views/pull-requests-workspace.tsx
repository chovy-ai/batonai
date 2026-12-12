import { useService } from '@batonai/bedrock/di/react';
import {
  RIGHT_PANEL_WIDTH_VAR,
  usePanelInlineSize,
  usePersistCallback,
  useTranslator,
} from '@batonai/ui';
import { Button, RightPanelResizeHandle } from '@batonai/ui/components';
import { ArrowLeft } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type CSSProperties, useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestListColumn } from './pull-request-list-column';

const MIN_DETAIL_WIDTH = 420;
const MAX_DETAIL_WIDTH = 1200;

export interface PullRequestsWorkspaceProps {
  readonly onSelectPullRequestUrl?: (repoFullName: string, number: number) => void;
  readonly onClearSelectionUrl?: () => void;
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly isCompact?: boolean;
}

export const PullRequestsWorkspace = observer(function PullRequestsWorkspace({
  onSelectPullRequestUrl,
  onClearSelectionUrl,
  onOpenExternalUrl,
  isCompact = false,
}: PullRequestsWorkspaceProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { activeDetail, selectedRef, layout } = service.model;

  const handleWidthCommit = usePersistCallback((width: number) => {
    service.updateLayout({ detailWidth: Math.round(width) });
  });

  const panelSize = usePanelInlineSize({
    enabled: !isCompact,
    width: layout.detailWidth,
    minWidth: MIN_DETAIL_WIDTH,
    maxWidth: MAX_DETAIL_WIDTH,
    siblingMinWidth: 320,
    maxViewportFraction: 0.78,
    onWidthCommit: handleWidthCommit,
  });

  const handleDetailNodeRef = usePersistCallback((node: HTMLDivElement | null) => {
    if (!node || isCompact) {
      return undefined;
    }
    return panelSize.observeRow(node);
  });

  const detailStyle = useMemo<CSSProperties | undefined>(
    () =>
      isCompact
        ? undefined
        : ({
            [RIGHT_PANEL_WIDTH_VAR]: `${panelSize.width}px`,
            width: `var(${RIGHT_PANEL_WIDTH_VAR})`,
          } as CSSProperties),
    [isCompact, panelSize.width],
  );

  const handleBackToList = usePersistCallback(() => {
    service.clearSelection();
    onClearSelectionUrl?.();
  });

  const showingDetailOnly = isCompact && Boolean(selectedRef);
  const showingListOnly = isCompact && !selectedRef;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-background">
      {!showingDetailOnly ? (
        <div className="flex min-h-0 min-w-80 flex-1 flex-col border-r border-border">
          <PullRequestListColumn
            onSelectPullRequestUrl={onSelectPullRequestUrl}
            onOpenExternalUrl={onOpenExternalUrl}
          />
        </div>
      ) : null}
      {!showingListOnly ? (
        <div
          ref={handleDetailNodeRef}
          className={
            isCompact
              ? 'relative flex min-h-0 min-w-0 flex-1 flex-col'
              : 'relative flex min-h-0 shrink-0 flex-col'
          }
          style={detailStyle}
        >
          {!isCompact ? (
            <RightPanelResizeHandle
              handlers={panelSize.handlers}
              label={t('resizePanelsLabel')}
              valueNow={panelSize.width}
              valueMin={panelSize.minWidth}
              valueMax={panelSize.maxWidth}
              onStepWidth={handleWidthCommit}
            />
          ) : (
            <div className="flex h-11 shrink-0 items-center border-b border-border px-3">
              <Button variant="ghost" size="sm" onClick={handleBackToList}>
                <ArrowLeft aria-hidden className="size-3.5" />
                <span>{t('backToList')}</span>
              </Button>
            </div>
          )}
          <section className="flex min-h-0 min-w-0 flex-1 flex-col p-6">
            {activeDetail?.pullRequest ? (
              <h2 className="text-base font-semibold text-foreground">
                {`#${activeDetail.pullRequest.number} ${activeDetail.pullRequest.title}`}
              </h2>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
                <p className="text-sm font-medium text-foreground">{t('selectPromptTitle')}</p>
                <p className="text-xs text-muted-foreground">{t('selectPromptDescription')}</p>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
});
