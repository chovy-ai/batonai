import { type ChangeEvent, type KeyboardEvent, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import type { EffortChoiceOption } from './effort-glyph-helpers';
import type { ServiceTierChoiceOption } from './model-picker-footer';
import type { ModelPickerTabId } from './model-picker-sidebar';
import type { PermissionModePickerLabels } from './permission-mode-picker';
import type { PermissionModeChoice } from './session-settings-bar';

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
  readonly description?: string;
  readonly isDefault?: boolean;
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
  readonly serviceTier?: string;
  readonly favorites?: string;
  readonly providers?: string;
  readonly defaultBadge?: string;
  readonly addFavorite?: string;
  readonly removeFavorite?: string;
}

export interface ModelPickerProps {
  readonly provider: ModelProviderId;
  readonly modelId: string;
  readonly providers: readonly ModelProviderOption[];
  readonly models: readonly ModelChoiceOption[];
  readonly favoriteModels?: readonly FavoriteModelItem[];
  readonly reasoningEffort?: string;
  readonly reasoningOptions?: readonly EffortChoiceOption[];
  readonly serviceTier?: string;
  readonly serviceTierOptions?: readonly ServiceTierChoiceOption[];
  readonly permissionMode?: PermissionModeChoice;
  readonly permissionLabels?: PermissionModePickerLabels;
  readonly disabled?: boolean;
  readonly defaultOpen?: boolean;
  readonly labels: ModelPickerLabels;
  readonly onSelectProvider: (provider: ModelProviderId) => void;
  readonly onSelectModel: (modelId: string, provider?: ModelProviderId) => void;
  readonly onToggleFavorite?: (provider: ModelProviderId, modelId: string) => void;
  readonly onChangeReasoningEffort?: (effort: string) => void;
  readonly onChangeServiceTier?: (tier: string) => void;
  readonly onChangePermissionMode?: (mode: PermissionModeChoice) => void;
}

interface UseModelPickerStateInput {
  readonly provider: ModelProviderId;
  readonly models: readonly ModelChoiceOption[];
  readonly favoriteModels: readonly FavoriteModelItem[];
  readonly reasoningOptions: readonly EffortChoiceOption[];
  readonly defaultOpen: boolean;
  readonly onSelectProvider: (provider: ModelProviderId) => void;
  readonly onSelectModel: (modelId: string, provider?: ModelProviderId) => void;
}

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

export function useModelPickerState({
  provider,
  models,
  favoriteModels,
  reasoningOptions,
  defaultOpen,
  onSelectProvider,
  onSelectModel,
}: UseModelPickerStateInput) {
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<ModelPickerTabId>(provider);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const effortColumnRef = useRef<HTMLDivElement | null>(null);

  const favoriteKeySet = useMemo(
    () => new Set(favoriteModels.map((item) => `${item.provider}:${item.modelId}`)),
    [favoriteModels],
  );

  const displayedModels = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const base =
      selectedTab === 'favorites' && !normalized
        ? models.filter((item) => favoriteKeySet.has(`${item.provider ?? provider}:${item.id}`))
        : models;
    if (!normalized) {
      return base;
    }
    return base.filter(
      (item) =>
        item.name.toLowerCase().includes(normalized) ||
        item.id.toLowerCase().includes(normalized) ||
        (item.description ?? '').toLowerCase().includes(normalized),
    );
  }, [favoriteKeySet, models, provider, query, selectedTab]);

  const focusEffortColumn = usePersistCallback(() => {
    const column = effortColumnRef.current;
    const target =
      column?.querySelector<HTMLButtonElement>('[data-effort-row="true"][aria-pressed="true"]') ??
      column?.querySelector<HTMLButtonElement>('[data-effort-row="true"]');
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

  const handlePickModel = usePersistCallback(
    (nextModelId: string, itemProvider?: ModelProviderId) => {
      if (itemProvider && itemProvider !== provider) {
        onSelectProvider(itemProvider);
      }
      onSelectModel(nextModelId, itemProvider);
      if (reasoningOptions.length > 0) {
        requestAnimationFrame(() => focusEffortColumn());
      }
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

  const handleHorizontalOrDigitKey = usePersistCallback(
    (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.key === 'ArrowLeft' && query.length === 0) {
        if (focusSidebarFromInput(event.currentTarget)) {
          event.preventDefault();
        }
        return;
      }
      const atEnd = event.currentTarget.selectionStart === query.length;
      if (event.key === 'ArrowRight' && reasoningOptions.length > 0 && atEnd) {
        event.preventDefault();
        focusEffortColumn();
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

  return {
    open,
    query,
    selectedTab,
    highlightedIndex,
    setHighlightedIndex,
    searchInputRef,
    effortColumnRef,
    favoriteKeySet,
    displayedModels,
    focusSearch,
    handleOpenChange,
    handleSearchChange,
    handleSelectTab,
    handlePickModel,
    handleSearchKeyDown,
  };
}
