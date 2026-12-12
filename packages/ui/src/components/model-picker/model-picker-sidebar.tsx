import {
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { AntigravityLogo, ClaudeLogo, OpenAIBlossom, Star } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ModelProviderId, ModelProviderOption } from './model-picker';

export type ModelPickerTabId = ModelProviderId | 'favorites';

export interface ModelPickerSidebarProps {
  readonly selectedTab: ModelPickerTabId;
  readonly providers: readonly ModelProviderOption[];
  readonly showFavorites: boolean;
  readonly favoritesLabel: string;
  readonly providersAriaLabel: string;
  readonly onSelectTab: (tab: ModelPickerTabId) => void;
  readonly onFocusSearch: () => void;
}

function renderSidebarProviderIcon(provider: ModelProviderId) {
  if (provider === 'claude') {
    return <ClaudeLogo size={18} aria-hidden />;
  }
  if (provider === 'codex') {
    return <OpenAIBlossom size={18} aria-hidden />;
  }
  return <AntigravityLogo size={18} aria-hidden />;
}

export const ModelPickerSidebar = memo(function ModelPickerSidebar({
  selectedTab,
  providers,
  showFavorites,
  favoritesLabel,
  providersAriaLabel,
  onSelectTab,
  onFocusSearch,
}: ModelPickerSidebarProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [indicatorTop, setIndicatorTop] = useState<number | null>(null);

  useLayoutEffect(() => {
    const content = containerRef.current;
    const expectedCount = providers.length + (showFavorites ? 1 : 0);
    if (!content || expectedCount === 0) {
      return;
    }
    const items = Array.from(content.querySelectorAll<HTMLElement>('[data-model-picker-provider]'));
    const match = items.find((el) => el.dataset.modelPickerProvider === selectedTab);
    if (!match) {
      setIndicatorTop(null);
      return;
    }
    setIndicatorTop(match.offsetTop + match.offsetHeight / 2 - 10);
  }, [providers.length, selectedTab, showFavorites]);

  const handleSelectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const tab = event.currentTarget.dataset.tabId as ModelPickerTabId | undefined;
    if (tab) {
      onSelectTab(tab);
    }
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      onFocusSearch();
    }
  });

  const indicatorStyle = useMemo(
    () => (indicatorTop !== null ? { top: indicatorTop } : undefined),
    [indicatorTop],
  );

  return (
    <div
      data-model-picker-sidebar="true"
      role="toolbar"
      aria-label={providersAriaLabel}
      aria-orientation="vertical"
      onKeyDown={handleKeyDown}
      className="w-11 shrink-0 overflow-hidden bg-muted/30"
    >
      <div ref={containerRef} className="relative flex min-h-full flex-col gap-1 p-1">
        {indicatorStyle ? (
          <div
            data-model-picker-selected-indicator="true"
            style={indicatorStyle}
            className="pointer-events-none absolute right-1 z-10 h-5 w-0.75 rounded-full bg-primary transition-[top] duration-200 ease-out"
          />
        ) : null}

        {showFavorites ? (
          <>
            <div className="relative w-full" data-model-picker-provider="favorites">
              <SharedTooltipTrigger label={favoritesLabel} side="left" sideOffset={8}>
                <button
                  type="button"
                  data-tab-id="favorites"
                  aria-label={favoritesLabel}
                  aria-pressed={selectedTab === 'favorites'}
                  onClick={handleSelectClick}
                  className={cn(
                    'relative isolate flex aspect-square w-full cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-foreground/10 focus-visible:bg-foreground/10 focus-visible:outline-none',
                    selectedTab === 'favorites' ? 'text-warning' : 'text-muted-foreground',
                  )}
                >
                  <Star className="size-4.5 shrink-0 fill-current" aria-hidden />
                </button>
              </SharedTooltipTrigger>
            </div>
            <div className="border-b border-border/70" aria-hidden="true" />
          </>
        ) : null}

        {providers.map((item) => {
          const tooltip = item.available
            ? item.label
            : item.reason
              ? `${item.label}: ${item.reason}`
              : item.label;
          return (
            <div key={item.id} className="relative w-full" data-model-picker-provider={item.id}>
              <SharedTooltipTrigger label={tooltip} side="left" sideOffset={8}>
                <span className="relative block w-full">
                  <button
                    type="button"
                    data-tab-id={item.id}
                    disabled={!item.available}
                    aria-label={tooltip}
                    aria-pressed={selectedTab === item.id}
                    onClick={handleSelectClick}
                    className={cn(
                      'relative isolate flex aspect-square w-full cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-foreground/10 focus-visible:bg-foreground/10 focus-visible:outline-none',
                      !item.available && 'cursor-not-allowed opacity-40 hover:bg-transparent',
                    )}
                  >
                    {renderSidebarProviderIcon(item.id)}
                  </button>
                </span>
              </SharedTooltipTrigger>
            </div>
          );
        })}
      </div>
    </div>
  );
});
