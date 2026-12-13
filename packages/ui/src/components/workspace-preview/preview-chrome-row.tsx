import {
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  memo,
  type ReactNode,
  type RefObject,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Globe2 } from '../../icons';
import { Button } from '../button/button';
import { InputGroup } from '../input-group/input-group';
import { InputGroupAddon } from '../input-group/input-group-addon';
import { InputGroupInput } from '../input-group/input-group-input';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PreviewNavButtons } from './preview-nav-buttons';

export interface PreviewChromeRowLabels {
  readonly urlPlaceholder: string;
  readonly refresh: string;
  readonly openExternal: string;
  readonly stopLoading?: string;
  readonly back?: string;
  readonly forward?: string;
  readonly navigationGroup?: string;
}

export interface PreviewChromeRowProps {
  readonly url: string;
  readonly loading?: boolean;
  readonly canGoBack?: boolean;
  readonly canGoForward?: boolean;
  readonly showNavigation?: boolean;
  readonly urlInputRef?: RefObject<HTMLInputElement | null>;
  readonly labels: PreviewChromeRowLabels;
  readonly leadingActions?: ReactNode;
  readonly trailingActions?: ReactNode;
  readonly onSubmitUrl: (url: string) => void;
  readonly onRefresh: () => void;
  readonly onStopLoading?: () => void;
  readonly onBack?: () => void;
  readonly onForward?: () => void;
  readonly onOpenExternal?: () => void;
}

export const PreviewChromeRow = memo(function PreviewChromeRow({
  url,
  loading = false,
  canGoBack = false,
  canGoForward = false,
  showNavigation = false,
  urlInputRef,
  labels,
  leadingActions,
  trailingActions,
  onSubmitUrl,
  onRefresh,
  onStopLoading,
  onBack,
  onForward,
  onOpenExternal,
}: PreviewChromeRowProps) {
  const [draft, setDraft] = useState(url);
  const [focused, setFocused] = useState(false);

  const renderNavButtons = showNavigation || Boolean(onBack) || Boolean(onForward);
  const refreshLabel = loading ? (labels.stopLoading ?? 'Stop') : labels.refresh;

  const handleChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) =>
    setDraft(e.target.value),
  );
  const handleFocus = usePersistCallback((e: FocusEvent<HTMLInputElement>) => {
    const target = e.currentTarget;
    setDraft(url);
    setFocused(true);
    queueMicrotask(() => target.select());
  });
  const handleBlur = usePersistCallback(() => setFocused(false));
  const handleSubmit = usePersistCallback((e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    onSubmitUrl(trimmed);
    setFocused(false);
    urlInputRef?.current?.blur();
  });
  const handleKeyDown = usePersistCallback((e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) {
      if (e.key === 'Enter') {
        e.preventDefault();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(url);
      setFocused(false);
      e.currentTarget.blur();
    }
  });
  const handleRefreshOrStop = usePersistCallback(() => {
    if (loading && onStopLoading) {
      onStopLoading();
    } else {
      onRefresh();
    }
  });

  return (
    <div data-slot="preview-chrome-row" className="relative shrink-0">
      <form
        onSubmit={handleSubmit}
        className="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2"
      >
        <PreviewNavButtons
          showNavigation={renderNavButtons}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          loading={loading}
          refreshDisabled={!url}
          navigationLabel={labels.navigationGroup ?? 'Navigation'}
          backLabel={labels.back ?? 'Back'}
          forwardLabel={labels.forward ?? 'Forward'}
          refreshLabel={refreshLabel}
          onBack={onBack}
          onForward={onForward}
          onRefreshOrStop={handleRefreshOrStop}
        />

        {leadingActions}

        <InputGroup variant="ghost" className="group/address h-7 flex-1">
          <InputGroupAddon align="inline-start">
            <Globe2 className="size-3.5 text-muted-foreground" aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            ref={urlInputRef}
            size="sm"
            value={focused ? draft : url}
            onChange={handleChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            placeholder={labels.urlPlaceholder}
            aria-label={labels.urlPlaceholder}
            data-preview-url-input=""
            spellCheck={false}
          />
          {onOpenExternal && url && !focused ? (
            <InputGroupAddon align="inline-end">
              <SharedTooltipTrigger label={labels.openExternal} side="bottom">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={labels.openExternal}
                  onClick={onOpenExternal}
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                </Button>
              </SharedTooltipTrigger>
            </InputGroupAddon>
          ) : null}
        </InputGroup>

        {trailingActions}
      </form>
      <div
        aria-hidden="true"
        data-loading={loading ? 'true' : undefined}
        className="preview-loading-progress pointer-events-none absolute right-0 bottom-0 left-0 z-10 h-0.5 origin-left rounded-r-full bg-primary"
      />
    </div>
  );
});
