import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, X } from '../../icons';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import type { ImageLightboxItem } from '../message/image-lightbox';
import { Spinner } from '../spinner/spinner';
import { LiveElapsedText } from './live-elapsed-text';
import { ReasoningGroupRow } from './reasoning-group-row';
import { getWorkGroupHeaderIcon, summarizeWorkGroup } from './tool-classification';
import { type ViewedImageEntry, ViewedImagesStrip } from './viewed-images-strip';
import { WorkItemRow, type WorkItemView } from './work-item-row';

export interface WorkActivityGroupProps {
  readonly summary?: string;
  readonly status: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  readonly startedAt?: string;
  readonly durationMs?: number;
  readonly items: readonly WorkItemView[];
  readonly highlighted?: boolean;
  readonly defaultExpanded?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string, index?: number) => void;
  readonly onPreviewGallery?: (images: readonly ImageLightboxItem[], index: number) => void;
  readonly onLoadChangeDiff?: (itemId: string, changeIndex: number) => void;
  readonly onOpenDiff?: (path: string) => void;
  readonly loadFullDiffLabel?: string;
  readonly openDiffLabel?: string;
}

function isSingleDirectItem(items: readonly WorkItemView[]): WorkItemView | undefined {
  if (items.length !== 1) {
    return undefined;
  }
  const single = items[0];
  if (!single || single.kind === 'reasoning') {
    return undefined;
  }
  if (single.status === 'in_progress' && single.tool !== 'TodoWrite') {
    return undefined;
  }
  return single;
}

function renderGroupHeaderIcon(
  items: readonly WorkItemView[],
  isRunning: boolean,
  isFailed: boolean,
) {
  if (isRunning) {
    return <Spinner className="size-3.5 text-info" />;
  }
  const HeaderIcon = getWorkGroupHeaderIcon(items);
  return (
    <HeaderIcon
      className={cn('size-3.5', isFailed ? 'text-tool-error-icon/40' : 'text-icon-muted')}
    />
  );
}

export const WorkActivityGroup = memo(function WorkActivityGroup({
  summary,
  status,
  startedAt,
  durationMs,
  items,
  highlighted = false,
  defaultExpanded,
  onPreviewImage,
  onPreviewGallery,
  onLoadChangeDiff,
  onOpenDiff,
  loadFullDiffLabel,
  openDiffLabel,
}: WorkActivityGroupProps) {
  const isRunning = status === 'in_progress';
  const isFailed = status === 'failed';
  const isPureReasoning = items.length > 0 && items.every((item) => item.kind === 'reasoning');
  const [expanded, setExpanded] = useState(defaultExpanded ?? (isRunning && !isPureReasoning));
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));

  const viewedImages = useMemo<readonly ViewedImageEntry[]>(
    () =>
      items
        .filter((item): item is WorkItemView & { imageUrl: string } => Boolean(item.imageUrl))
        .map((item) => ({ id: item.id, src: item.imageUrl, alt: item.title, name: item.title })),
    [items],
  );

  const singleItem = isSingleDirectItem(items);
  if (singleItem) {
    return (
      <section data-slot="work-activity-group" className="flex min-w-0 flex-col pb-1">
        <WorkItemRow
          item={singleItem}
          highlighted={highlighted}
          onPreviewImage={onPreviewImage}
          onLoadChangeDiff={onLoadChangeDiff}
          onOpenDiff={onOpenDiff}
          loadFullDiffLabel={loadFullDiffLabel}
          openDiffLabel={openDiffLabel}
        />
        {viewedImages.length > 0 ? (
          <ViewedImagesStrip
            images={viewedImages}
            onPreviewImage={onPreviewImage}
            onPreviewGallery={onPreviewGallery}
          />
        ) : null}
      </section>
    );
  }

  const effectiveStartedAt = startedAt ?? items[0]?.startedAt;

  if (isPureReasoning) {
    return (
      <ReasoningGroupRow
        items={items}
        isRunning={isRunning}
        isFailed={isFailed}
        startedAt={effectiveStartedAt}
        durationMs={durationMs}
        expanded={expanded}
        highlighted={highlighted}
        onToggle={toggleExpanded}
      />
    );
  }

  const resolvedSummary = summary || summarizeWorkGroup(items, isRunning).summary;

  return (
    <section
      data-slot="work-activity-group"
      className={cn(
        'flex min-w-0 flex-col pb-1',
        highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring',
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        className="group/worklog flex min-h-6 w-full cursor-pointer items-center gap-1.5 rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          {renderGroupHeaderIcon(items, isRunning, isFailed)}
        </span>
        <span
          ref={isRunning ? observeVisibleAnimation : undefined}
          className={cn(
            'min-w-0 flex-1 truncate text-secondary-label transition-colors group-hover/worklog:text-foreground',
            isRunning && 'live-tool-shine',
          )}
        >
          {resolvedSummary}
        </span>
        {isFailed ? <X className="size-3 shrink-0 text-tool-error-icon" aria-hidden /> : null}
        <LiveElapsedText
          startedAt={effectiveStartedAt}
          running={isRunning}
          durationMs={durationMs}
        />
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground/70 transition-transform',
            expanded && 'rotate-90',
          )}
        />
      </button>

      {expanded ? (
        <div className="max-h-[min(18rem,50dvh)] min-w-0 overflow-y-auto ps-3">
          <div className="flex min-w-0 flex-col">
            {items.map((item) => (
              <WorkItemRow
                key={item.id}
                item={item}
                onPreviewImage={onPreviewImage}
                onLoadChangeDiff={onLoadChangeDiff}
                onOpenDiff={onOpenDiff}
                loadFullDiffLabel={loadFullDiffLabel}
                openDiffLabel={openDiffLabel}
              />
            ))}
          </div>
        </div>
      ) : null}

      {viewedImages.length > 0 ? (
        <ViewedImagesStrip
          images={viewedImages}
          onPreviewImage={onPreviewImage}
          onPreviewGallery={onPreviewGallery}
        />
      ) : null}
    </section>
  );
});
