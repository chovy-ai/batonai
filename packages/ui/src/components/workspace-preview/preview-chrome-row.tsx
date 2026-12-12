import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  memo,
  type RefObject,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, Globe2 } from '../../icons';
import { Button } from '../button/button';
import { InputGroup } from '../input-group/input-group';
import { InputGroupAddon } from '../input-group/input-group-addon';
import { InputGroupInput } from '../input-group/input-group-input';
import { RefreshIcon } from '../refresh-icon/refresh-icon';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PreviewChromeRowLabels {
  readonly urlPlaceholder: string;
  readonly refresh: string;
  readonly openExternal: string;
}

export interface PreviewChromeRowProps {
  readonly url: string;
  readonly loading?: boolean;
  readonly urlInputRef?: RefObject<HTMLInputElement | null>;
  readonly labels: PreviewChromeRowLabels;
  readonly onSubmitUrl: (url: string) => void;
  readonly onRefresh: () => void;
  readonly onOpenExternal?: () => void;
}

export const PreviewChromeRow = memo(function PreviewChromeRow({
  url,
  loading = false,
  urlInputRef,
  labels,
  onSubmitUrl,
  onRefresh,
  onOpenExternal,
}: PreviewChromeRowProps) {
  const [draft, setDraft] = useState(url);
  const [focused, setFocused] = useState(false);

  const handleChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setDraft(event.target.value);
  });

  const handleFocus = usePersistCallback(() => {
    setDraft(url);
    setFocused(true);
  });

  const handleBlur = usePersistCallback(() => {
    setFocused(false);
  });

  const handleSubmit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    onSubmitUrl(trimmed);
    setFocused(false);
    urlInputRef?.current?.blur();
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDraft(url);
      setFocused(false);
      event.currentTarget.blur();
    }
  });

  return (
    <div data-slot="preview-chrome-row" className="relative shrink-0">
      <form
        onSubmit={handleSubmit}
        className="flex h-9 shrink-0 items-center gap-1 border-b border-border/60 bg-background px-2"
      >
        <SharedTooltipTrigger label={labels.refresh} side="bottom">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={!url}
            aria-label={labels.refresh}
            onClick={onRefresh}
          >
            <RefreshIcon refreshing={loading} className="size-3.5" />
          </Button>
        </SharedTooltipTrigger>

        <InputGroup variant="ghost" className="h-7 flex-1">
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
      </form>
      {loading ? (
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 bg-primary/70"
        />
      ) : null}
    </div>
  );
});
