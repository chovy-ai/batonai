import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowUpRight, Globe, Globe2, History, Server, X } from '../../icons';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyMedia } from '../empty/empty-media';
import { EmptyTitle } from '../empty/empty-title';
import { type PreviewErrorInfo, PreviewUnreachableState } from './preview-unreachable-state';

export interface PreviewEmptyPreset {
  readonly label: string;
  readonly url: string;
  readonly description?: string;
}

export interface PreviewRecentEntry {
  readonly url: string;
  readonly title?: string;
  readonly visitedLabel?: string;
}

export interface PreviewEmptyStateLabels {
  readonly title: string;
  readonly description: string;
  readonly quickLaunch: string;
  readonly recentlyUsed?: string;
  readonly removeRecent?: string;
  readonly unreachableTitle?: string;
  readonly details?: string;
  readonly hideDetails?: string;
  readonly reload?: string;
}

export interface PreviewEmptyStateProps {
  readonly presets?: readonly PreviewEmptyPreset[];
  readonly recentEntries?: readonly PreviewRecentEntry[];
  readonly error?: PreviewErrorInfo;
  readonly labels: PreviewEmptyStateLabels;
  readonly onSelectUrl: (url: string) => void;
  readonly onRemoveRecent?: (url: string) => void;
  readonly onReloadError?: () => void;
}

const DEFAULT_PRESETS: readonly PreviewEmptyPreset[] = [
  { label: 'localhost:3000', url: 'http://localhost:3000', description: 'Local web server' },
  { label: 'localhost:5173', url: 'http://localhost:5173', description: 'Vite dev server' },
  { label: 'localhost:8080', url: 'http://localhost:8080', description: 'Local HTTP server' },
];

export const PreviewEmptyState = memo(function PreviewEmptyState({
  presets = DEFAULT_PRESETS,
  recentEntries = [],
  error,
  labels,
  onSelectUrl,
  onRemoveRecent,
  onReloadError,
}: PreviewEmptyStateProps) {
  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const url = event.currentTarget.dataset.presetUrl;
    if (url) {
      onSelectUrl(url);
    }
  });
  const handleRemoveClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const url = event.currentTarget.dataset.recentUrl;
    if (url) {
      onRemoveRecent?.(url);
    }
  });

  if (error) {
    return (
      <PreviewUnreachableState
        error={error}
        title={labels.unreachableTitle}
        detailsLabel={labels.details}
        hideDetailsLabel={labels.hideDetails}
        reloadLabel={labels.reload}
        onReload={onReloadError}
      />
    );
  }

  if (presets.length === 0 && recentEntries.length === 0) {
    return (
      <Empty data-slot="preview-empty-state" className="h-full">
        <EmptyMedia variant="icon">
          <Globe className="size-4.5 text-muted-foreground" aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{labels.title}</EmptyTitle>
        <EmptyDescription>{labels.description}</EmptyDescription>
      </Empty>
    );
  }

  return (
    <div
      data-slot="preview-empty-state"
      className="flex h-full min-h-0 flex-1 overflow-y-auto px-5 py-8"
    >
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
        {recentEntries.length > 0 ? (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <History className="size-3.5 shrink-0" aria-hidden />
              <h3 className="font-medium text-foreground">
                {labels.recentlyUsed ?? 'Recently used'}
              </h3>
            </div>
            <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-background">
              {recentEntries.map((entry) => (
                <div key={entry.url} className="group relative flex w-full items-center">
                  <button
                    type="button"
                    data-preset-url={entry.url}
                    onClick={handleSelectClick}
                    className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 pr-10 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background text-muted-foreground">
                      <Globe2 className="size-3.5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-xs font-medium text-foreground">
                        {entry.title ?? entry.url}
                      </span>
                      <span className="truncate text-2xs text-muted-foreground">
                        {entry.visitedLabel ? `${entry.url} · ${entry.visitedLabel}` : entry.url}
                      </span>
                    </span>
                  </button>
                  {onRemoveRecent ? (
                    <button
                      type="button"
                      data-recent-url={entry.url}
                      aria-label={labels.removeRecent ?? `Remove ${entry.url}`}
                      onClick={handleRemoveClick}
                      className="absolute right-2.5 cursor-pointer rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring group-hover:opacity-100"
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {presets.length > 0 ? (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Server className="size-3.5 shrink-0" aria-hidden />
              <h3 className="font-medium text-foreground">{labels.quickLaunch}</h3>
            </div>
            <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-background">
              {presets.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  data-preset-url={preset.url}
                  onClick={handleSelectClick}
                  className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background text-muted-foreground">
                    <Globe2 className="size-3.5" aria-hidden />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-xs font-medium text-foreground">
                      {preset.description ?? preset.label}
                    </span>
                    <span className="truncate font-mono text-2xs text-muted-foreground">
                      {preset.label}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="size-3.5 shrink-0 text-muted-foreground/70"
                    aria-hidden
                  />
                </button>
              ))}
            </div>
            <p className="px-1 text-xs text-muted-foreground">{labels.description}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
});
