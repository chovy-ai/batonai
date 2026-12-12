import { type ChangeEvent, type KeyboardEvent, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  type EffortChoiceOption,
  type EffortDisplayMode,
  resolveEffortGlyph,
  resolveServiceTierSpeed,
} from './effort-glyph-helpers';
import type { ServiceTierChoiceOption } from './model-picker-footer';
import type { ModelPickerTabId } from './model-picker-sidebar';
import type { PermissionModePickerLabels } from './permission-mode-picker';
import type { PermissionModeChoice } from './session-settings-bar';

export const EMPTY_EFFORTS: readonly EffortChoiceOption[] = [];
export const EMPTY_TIERS: readonly ServiceTierChoiceOption[] = [];
export const EMPTY_FAVORITES: readonly FavoriteModelItem[] = [];
export const DOCKED_COLLISION = { side: 'shift', align: 'shift' } as const;

function focusSidebarFromInput(input: HTMLInputElement): boolean {
  const sidebar = input
    .closest('[data-model-picker-content]')
    ?.querySelector('[data-model-picker-sidebar]');
  const activeBtn =
    sidebar?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:not(:disabled)') ??
    sidebar?.querySelector<HTMLButtonElement>('button:not(:disabled)');
  if (!activeBtn) {
    return false;
  }
  activeBtn.focus();
  return true;
}

function sortFavoritesFirst(
  items: readonly ModelChoiceOption[],
  provider: ModelProviderId,
  favoriteKeySet: ReadonlySet<string>,
): ModelChoiceOption[] {
  const favorites: ModelChoiceOption[] = [];
  const rest: ModelChoiceOption[] = [];
  for (const item of items) {
    const key = `${item.provider ?? provider}:${item.id}`;
    if (favoriteKeySet.has(key)) {
      favorites.push(item);
    } else {
      rest.push(item);
    }
  }
  return [...favorites, ...rest];
}

export function resolveTriggerPresentation(input: {
  readonly provider: ModelProviderId;
  readonly modelId: string;
  readonly models: readonly ModelChoiceOption[];
  readonly reasoningEffort?: string;
  readonly reasoningOptions: readonly EffortChoiceOption[];
  readonly effortDisplay: EffortDisplayMode;
  readonly serviceTier?: string;
  readonly serviceTierOptions: readonly ServiceTierChoiceOption[];
  readonly selectModelLabel: string;
  readonly unavailableLabel: string;
}) {
  const activeModel = input.models.find(
    (item) => item.id === input.modelId && (item.provider ?? input.provider) === input.provider,
  );
  const currentModelLabel = activeModel?.name ?? (input.modelId || input.selectModelLabel);
  const effortGlyph = resolveEffortGlyph(input.reasoningOptions, input.reasoningEffort);
  const tierSpeed = resolveServiceTierSpeed(input.serviceTier);
  const currentTierLabel = input.serviceTierOptions.find(
    (item) => item.id === input.serviceTier,
  )?.label;
  const unavailableText = activeModel?.isUnavailable ? input.unavailableLabel : undefined;
  const triggerTooltip = [currentModelLabel, effortGlyph?.label, currentTierLabel, unavailableText]
    .filter(Boolean)
    .join(' · ');
  const effortWord = effortGlyph
    ? (effortGlyph.special ?? (input.effortDisplay === 'label' ? effortGlyph.label : null))
    : null;
  return {
    activeModel,
    currentModelLabel,
    currentTierLabel,
    effortGlyph,
    effortWord,
    tierSpeed,
    triggerTooltip,
  };
}

export type ModelProviderId = 'claude' | 'codex' | 'antigravity';

export interface ModelProviderOption {
  readonly id: ModelProviderId;
  readonly label: string;
  readonly available: boolean;
  readonly reason?: string;
}

export interface ModelChoiceOption {
  readonly id: string;
  readonly name: string;
  readonly provider?: ModelProviderId;
  readonly subProvider?: string;
  readonly description?: string;
  readonly badge?: 'new';
  readonly isDefault?: boolean;
  readonly isLegacy?: boolean;
  readonly isUnavailable?: boolean;
  readonly disabledReason?: string;
}

export interface FavoriteModelItem {
  readonly provider: ModelProviderId;
  readonly modelId: string;
}

export interface ModelPickerLabels {
  readonly searchPlaceholder: string;
  readonly noModels: string;
  readonly noFavorites?: string;
  readonly selectModel: string;
  readonly reasoningEffort?: string;
  readonly noEffortLevels?: string;
  readonly serviceTier?: string;
  readonly favorites?: string;
  readonly providers?: string;
  readonly defaultBadge?: string;
  readonly newBadge?: string;
  readonly unavailableBadge?: string;
  readonly showMore?: string;
  readonly showLess?: string;
  readonly addFavorite?: string;
  readonly removeFavorite?: string;
  readonly addProvider?: string;
  readonly providerLockedTooltip?: string;
}

export interface ModelPickerProps {
  readonly provider: ModelProviderId;
  readonly modelId: string;
  readonly providers: readonly ModelProviderOption[];
  readonly models: readonly ModelChoiceOption[];
  readonly favoriteModels?: readonly FavoriteModelItem[];
  readonly reasoningEffort?: string;
  readonly reasoningOptions?: readonly EffortChoiceOption[];
  readonly effortDisplay?: EffortDisplayMode;
  readonly serviceTier?: string;
  readonly serviceTierOptions?: readonly ServiceTierChoiceOption[];
  readonly permissionMode?: PermissionModeChoice;
  readonly permissionLabels?: PermissionModePickerLabels;
  readonly disabledPermissionModes?: Readonly<Partial<Record<PermissionModeChoice, string>>>;
  readonly size?: 'sm' | 'xs';
  readonly popupAlign?: 'start' | 'end';
  readonly lockedProvider?: boolean;
  readonly disabled?: boolean;
  readonly defaultOpen?: boolean;
  readonly labels: ModelPickerLabels;
  readonly onSelectProvider: (provider: ModelProviderId) => void;
  readonly onSelectModel: (modelId: string, provider?: ModelProviderId) => void;
  readonly onToggleFavorite?: (provider: ModelProviderId, modelId: string) => void;
  readonly onChangeReasoningEffort?: (effort: string) => void;
  readonly onChangeServiceTier?: (tier: string) => void;
  readonly onChangePermissionMode?: (mode: PermissionModeChoice) => void;
  readonly onAddProvider?: () => void;
}

export function useModelPickerState(props: ModelPickerProps) {
  const {
    provider,
    modelId,
    providers,
    models,
    favoriteModels = EMPTY_FAVORITES,
    reasoningEffort,
    reasoningOptions = EMPTY_EFFORTS,
    effortDisplay = 'bars',
    serviceTier,
    serviceTierOptions = EMPTY_TIERS,
    lockedProvider = false,
    defaultOpen = false,
    labels,
    onSelectProvider,
    onSelectModel,
    onChangeReasoningEffort,
    onAddProvider,
  } = props;
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<ModelPickerTabId>(provider);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [expandedLegacyTabs, setExpandedLegacyTabs] = useState<ReadonlySet<ModelProviderId>>(
    () => new Set<ModelProviderId>(),
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const effortColumnRef = useRef<HTMLDivElement | null>(null);

  const favoriteKeySet = useMemo(
    () => new Set(favoriteModels.map((item) => `${item.provider}:${item.modelId}`)),
    [favoriteModels],
  );

  const isSearching = query.trim().length > 0;
  const legacyExpanded = selectedTab !== 'favorites' && expandedLegacyTabs.has(selectedTab);

  const { displayedModels, hasLegacyModels } = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const scoped = lockedProvider
      ? models.filter((item) => (item.provider ?? provider) === provider)
      : models;

    if (normalized) {
      const matched = scoped.filter((item) => {
        const itemProvider = item.provider ?? provider;
        return (
          item.name.toLowerCase().includes(normalized) ||
          item.id.toLowerCase().includes(normalized) ||
          itemProvider.toLowerCase().includes(normalized) ||
          (item.subProvider ?? '').toLowerCase().includes(normalized) ||
          (item.description ?? '').toLowerCase().includes(normalized)
        );
      });
      return {
        displayedModels: sortFavoritesFirst(matched, provider, favoriteKeySet),
        hasLegacyModels: false,
      };
    }

    if (selectedTab === 'favorites') {
      const favs = scoped.filter((item) =>
        favoriteKeySet.has(`${item.provider ?? provider}:${item.id}`),
      );
      return { displayedModels: favs, hasLegacyModels: false };
    }

    const tabModels = scoped.filter((item) => (item.provider ?? provider) === selectedTab);
    const sorted = sortFavoritesFirst(tabModels, provider, favoriteKeySet);
    const current: ModelChoiceOption[] = [];
    const legacy: ModelChoiceOption[] = [];
    for (const item of sorted) {
      const isFav = favoriteKeySet.has(`${item.provider ?? provider}:${item.id}`);
      if (item.isLegacy && !isFav) {
        legacy.push(item);
      } else {
        current.push(item);
      }
    }
    return {
      displayedModels: legacyExpanded ? [...current, ...legacy] : current,
      hasLegacyModels: legacy.length > 0,
    };
  }, [favoriteKeySet, legacyExpanded, lockedProvider, models, provider, query, selectedTab]);

  const focusEffortColumn = usePersistCallback(() => {
    const column = effortColumnRef.current;
    const target =
      column?.querySelector<HTMLButtonElement>(
        '[data-effort-row="true"][aria-checked="true"]:not(:disabled)',
      ) ?? column?.querySelector<HTMLButtonElement>('[data-effort-row="true"]:not(:disabled)');
    target?.focus();
  });

  const focusSearch = usePersistCallback(() => {
    searchInputRef.current?.focus();
  });

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setSelectedTab(provider);
      setQuery('');
      setHighlightedIndex(0);
    }
  });

  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
    setHighlightedIndex(0);
  });

  const handleSelectTab = usePersistCallback((tab: ModelPickerTabId) => {
    setSelectedTab(tab);
    setHighlightedIndex(0);
    if (tab !== 'favorites') {
      onSelectProvider(tab);
    }
    searchInputRef.current?.focus();
  });

  const handleToggleLegacy = usePersistCallback(() => {
    if (selectedTab === 'favorites') {
      return;
    }
    setExpandedLegacyTabs((prev) => {
      const next = new Set(prev);
      if (next.has(selectedTab)) {
        next.delete(selectedTab);
      } else {
        next.add(selectedTab);
      }
      return next;
    });
  });

  const handleAddProvider = usePersistCallback(() => {
    setOpen(false);
    onAddProvider?.();
  });

  const handlePickModel = usePersistCallback(
    (nextModelId: string, itemProvider?: ModelProviderId) => {
      const chosen = models.find(
        (item) =>
          item.id === nextModelId && (item.provider ?? provider) === (itemProvider ?? provider),
      );
      if (chosen?.disabledReason) {
        return false;
      }
      if (itemProvider && itemProvider !== provider) {
        onSelectProvider(itemProvider);
      }
      onSelectModel(nextModelId, itemProvider);
      if (reasoningOptions.length > 0) {
        requestAnimationFrame(() => focusEffortColumn());
      }
      return true;
    },
  );

  const handleVerticalKey = usePersistCallback(
    (event: KeyboardEvent<HTMLInputElement>): boolean => {
      if (displayedModels.length === 0) {
        return false;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % displayedModels.length);
        return true;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + displayedModels.length) % displayedModels.length);
        return true;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const chosen = displayedModels[highlightedIndex] ?? displayedModels[0];
        if (chosen) {
          handlePickModel(chosen.id, chosen.provider);
        }
        return true;
      }
      return false;
    },
  );

  const shouldFocusSidebar = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (isSearching || event.altKey || event.ctrlKey || event.metaKey) {
      return false;
    }
    const isLeftAtEmpty = event.key === 'ArrowLeft' && !event.shiftKey && query.length === 0;
    const isShiftTab = event.key === 'Tab' && event.shiftKey;
    return isLeftAtEmpty || isShiftTab;
  });

  const handleRightToEffort = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    const unmodified = !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const atEnd = event.currentTarget.selectionStart === query.length;
    if (event.key !== 'ArrowRight' || !unmodified || !atEnd || reasoningOptions.length === 0) {
      return false;
    }
    event.preventDefault();
    const highlighted = displayedModels[highlightedIndex];
    const isDifferent =
      highlighted !== undefined &&
      (highlighted.id !== modelId || (highlighted.provider ?? provider) !== provider);
    if (!isDifferent || !handlePickModel(highlighted.id, highlighted.provider)) {
      focusEffortColumn();
    }
    return true;
  });

  const handleHorizontalOrDigitKey = usePersistCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (shouldFocusSidebar(event)) {
        if (focusSidebarFromInput(event.currentTarget)) {
          event.preventDefault();
        }
        return;
      }
      if (handleRightToEffort(event)) {
        return;
      }
      if (query.length === 0 && /^[1-9]$/.test(event.key) && !event.metaKey && !event.ctrlKey) {
        const target = displayedModels[Number(event.key) - 1];
        if (target) {
          event.preventDefault();
          handlePickModel(target.id, target.provider);
        }
      }
    },
  );

  const handleSearchKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (!handleVerticalKey(event)) {
      handleHorizontalOrDigitKey(event);
    }
  });

  const trigger = useMemo(
    () =>
      resolveTriggerPresentation({
        provider,
        modelId,
        models,
        reasoningEffort,
        reasoningOptions,
        effortDisplay,
        serviceTier,
        serviceTierOptions,
        selectModelLabel: labels.selectModel,
        unavailableLabel: labels.unavailableBadge ?? 'Unavailable',
      }),
    [
      effortDisplay,
      labels.selectModel,
      labels.unavailableBadge,
      modelId,
      models,
      provider,
      reasoningEffort,
      reasoningOptions,
      serviceTier,
      serviceTierOptions,
    ],
  );
  const isFavoritesView = selectedTab === 'favorites' && !isSearching;
  const emptyListText = isFavoritesView ? (labels.noFavorites ?? labels.noModels) : labels.noModels;
  const showSidebar = !isSearching && providers.length > 0;
  const showEffortColumn = Boolean(onChangeReasoningEffort) || reasoningOptions.length > 0;

  return {
    open,
    query,
    isSearching,
    isFavoritesView,
    emptyListText,
    showSidebar,
    showEffortColumn,
    trigger,
    selectedTab,
    highlightedIndex,
    setHighlightedIndex,
    searchInputRef,
    effortColumnRef,
    favoriteKeySet,
    displayedModels,
    hasLegacyModels,
    legacyExpanded,
    focusSearch,
    handleOpenChange,
    handleSearchChange,
    handleSelectTab,
    handleToggleLegacy,
    handleAddProvider,
    handlePickModel,
    handleSearchKeyDown,
  };
}
