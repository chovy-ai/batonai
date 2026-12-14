import { Toolbar } from '@base-ui/react/toolbar';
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
import { AntigravityLogo, ClaudeLogo, OpenAIBlossom, Plus, Star } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ModelProviderId, ModelProviderOption } from './model-picker';

export type ModelPickerTabId = ModelProviderId | 'favorites';

export interface ModelPickerSidebarProps {
  readonly selectedTab: ModelPickerTabId;
  readonly providers: readonly ModelProviderOption[];
  readonly lockedProvider?: ModelProviderId | null;
  readonly showFavorites: boolean;
  readonly favoritesLabel: string;
  readonly providersAriaLabel: string;
  readonly addProviderLabel?: string;
  readonly providerLockedTooltip?: string;
  readonly onSelectTab: (tab: ModelPickerTabId) => void;
  readonly onFocusSearch: () => void;
  readonly onAddProvider?: () => void;
}

const RAIL_BUTTON_CLASS =
  'relative isolate flex aspect-square w-full cursor-pointer items-center justify-center rounded-md text-foreground transition-colors hover:bg-foreground/10 focus-visible:bg-foreground/10 focus-visible:outline-none';

function renderSidebarProviderIcon(provider: ModelProviderId) {
  if (provider === 'claude') {
    return <ClaudeLogo size={20} aria-hidden />;
  }
  if (provider === 'codex') {
    return <OpenAIBlossom size={20} aria-hidden />;
  }
  return <AntigravityLogo size={20} aria-hidden />;
}

export const ModelPickerSidebar = memo(function ModelPickerSidebar({
  selectedTab,
  providers,
  lockedProvider = null,
  showFavorites,
  favoritesLabel,
  providersAriaLabel,
  addProviderLabel = 'Add provider',
  providerLockedTooltip = 'Unavailable in this conversation. Start a new conversation to switch providers.',
  onSelectTab,
  onFocusSearch,
  onAddProvider,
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
    <Toolbar.Root
      data-model-picker-sidebar="true"
      aria-label={providersAriaLabel}
      orientation="vertical"
      onKeyDown={handleKeyDown}
      className="flex w-11 shrink-0 flex-col overflow-hidden bg-muted/30"
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div ref={containerRef} className="relative flex min-h-full flex-col gap-1 p-1">
          {indicatorStyle ? (
            <div
              data-model-picker-selected-indicator="true"
              style={indicatorStyle}
              className="pointer-events-none absolute right-1 z-10 h-5 w-0.75 rounded-full bg-primary transition-[top] duration-200 ease-out motion-reduce:transition-none"
            />
          ) : null}

          {showFavorites ? (
            <>
              <div className="relative w-full" data-model-picker-provider="favorites">
                <SharedTooltipTrigger label={favoritesLabel} side="left" sideOffset={8}>
                  <Toolbar.Button
                    type="button"
                    data-tab-id="favorites"
                    aria-label={favoritesLabel}
                    aria-pressed={selectedTab === 'favorites'}
                    onClick={handleSelectClick}
                    className={RAIL_BUTTON_CLASS}
                  >
                    <Star className="size-5 shrink-0 fill-current" aria-hidden />
                  </Toolbar.Button>
                </SharedTooltipTrigger>
              </div>
              <div className="border-b border-border/70" aria-hidden="true" />
            </>
          ) : null}

          {providers.map((item) => {
            const isContextLocked = lockedProvider !== null && item.id !== lockedProvider;
            const isDisabled = !item.available || isContextLocked;
            const tooltip = !item.available
              ? item.reason
                ? `${item.label}: ${item.reason}`
                : item.label
              : isContextLocked
                ? `${item.label}: ${providerLockedTooltip}`
                : item.label;
            return (
              <div key={item.id} className="relative w-full" data-model-picker-provider={item.id}>
                <SharedTooltipTrigger label={tooltip} side="left" sideOffset={8}>
                  <span className="relative block w-full">
                    <Toolbar.Button
                      type="button"
                      data-tab-id={item.id}
                      disabled={isDisabled}
                      focusableWhenDisabled={!isDisabled}
                      aria-label={isDisabled ? tooltip : item.label}
                      aria-pressed={selectedTab === item.id}
                      onClick={handleSelectClick}
                      className={cn(
                        RAIL_BUTTON_CLASS,
                        isDisabled && 'cursor-not-allowed opacity-50 hover:bg-transparent',
                      )}
                    >
                      {renderSidebarProviderIcon(item.id)}
                    </Toolbar.Button>
                  </span>
                </SharedTooltipTrigger>
              </div>
            );
          })}
        </div>
      </div>

      {onAddProvider ? (
        <div className="shrink-0 p-1 pt-0">
          <SharedTooltipTrigger label={addProviderLabel} side="left" sideOffset={8}>
            <Toolbar.Button
              type="button"
              aria-label={addProviderLabel}
              onClick={onAddProvider}
              className={cn(
                RAIL_BUTTON_CLASS,
                'text-muted-foreground hover:text-foreground focus-visible:text-foreground',
              )}
            >
              <Plus className="size-5 shrink-0" aria-hidden />
            </Toolbar.Button>
          </SharedTooltipTrigger>
        </div>
      ) : null}
    </Toolbar.Root>
  );
});
