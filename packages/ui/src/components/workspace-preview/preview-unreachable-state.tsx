import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { WifiOff } from '../../icons';
import { Button } from '../button/button';

export interface PreviewErrorInfo {
  readonly url: string;
  readonly code?: string;
  readonly description: string;
}

export interface PreviewUnreachableStateProps {
  readonly error: PreviewErrorInfo;
  readonly title?: string;
  readonly detailsLabel?: string;
  readonly hideDetailsLabel?: string;
  readonly reloadLabel?: string;
  readonly onReload?: () => void;
}

function safeHost(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

export const PreviewUnreachableState = memo(function PreviewUnreachableState({
  error,
  title = "This site can't be reached",
  detailsLabel = 'Details',
  hideDetailsLabel = 'Hide details',
  reloadLabel = 'Reload',
  onReload,
}: PreviewUnreachableStateProps) {
  const [showDetails, setShowDetails] = useState(false);
  const host = safeHost(error.url);
  const toggleDetails = usePersistCallback(() => setShowDetails((prev) => !prev));

  return (
    <div
      role="alert"
      data-slot="preview-unreachable-state"
      className="flex h-full min-h-0 flex-1 overflow-y-auto bg-background"
    >
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-8 py-12">
        <div className="mb-5 flex size-11 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground">
          <WifiOff className="size-5" aria-hidden />
        </div>
        <h2 className="mb-2 text-lg font-semibold leading-tight text-foreground">{title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">{host}</span>
          {`: ${error.description}`}
        </p>

        {showDetails ? (
          <div className="mt-5 rounded-lg border border-border bg-muted/40 p-4 text-xs">
            <p className="mb-2 font-medium text-foreground">Try:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>Checking your connection</li>
              <li>Confirming the local dev server is running</li>
              <li>Checking proxy and firewall configuration</li>
            </ul>
          </div>
        ) : null}

        {error.code ? (
          <div className="mt-6 font-mono text-2xs uppercase tracking-wide text-muted-foreground">
            {error.code}
          </div>
        ) : null}

        <div className="mt-auto flex items-center gap-2 pt-8">
          <Button type="button" variant="outline" size="sm" onClick={toggleDetails}>
            {showDetails ? hideDetailsLabel : detailsLabel}
          </Button>
          <div className="flex-1" />
          {onReload ? (
            <Button type="button" size="sm" onClick={onReload}>
              {reloadLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
});
