import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Globe2 } from '../../icons';
import { Button } from '../button/button';

export interface PreviewEmptyPreset {
  readonly label: string;
  readonly url: string;
}

export interface PreviewEmptyStateLabels {
  readonly title: string;
  readonly description: string;
  readonly quickLaunch: string;
}

export interface PreviewEmptyStateProps {
  readonly presets?: readonly PreviewEmptyPreset[];
  readonly labels: PreviewEmptyStateLabels;
  readonly onSelectUrl: (url: string) => void;
}

const DEFAULT_PRESETS: readonly PreviewEmptyPreset[] = [
  { label: 'localhost:3000', url: 'http://localhost:3000' },
  { label: 'localhost:5173', url: 'http://localhost:5173' },
  { label: 'localhost:8080', url: 'http://localhost:8080' },
];

export const PreviewEmptyState = memo(function PreviewEmptyState({
  presets = DEFAULT_PRESETS,
  labels,
  onSelectUrl,
}: PreviewEmptyStateProps) {
  const handlePresetClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const url = event.currentTarget.dataset.presetUrl;
    if (url) {
      onSelectUrl(url);
    }
  });

  return (
    <div
      data-slot="preview-empty-state"
      className="flex h-full min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
        <Globe2 className="size-5" aria-hidden />
      </div>
      <div className="flex max-w-xs flex-col gap-1">
        <h3 className="text-sm font-medium text-foreground">{labels.title}</h3>
        <p className="text-xs text-muted-foreground">{labels.description}</p>
      </div>
      <div className="flex flex-col items-center gap-2">
        <span className="text-2xs font-medium text-muted-foreground">{labels.quickLaunch}</span>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {presets.map((preset) => (
            <Button
              key={preset.url}
              variant="outline"
              size="xs"
              data-preset-url={preset.url}
              onClick={handlePresetClick}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
});
