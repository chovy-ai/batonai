import type { IAgentConversationService } from '@batonai/feature-agent-conversation';
import { usePersistCallback } from '@batonai/ui';
import { useRef, useState } from 'react';
import type { OpenNewConversationPickerOptions } from './ui-configuration/registrations/agent-conversation/conversation-chrome-context';
import { conversationRoutes } from './ui-configuration/registrations/agent-conversation/conversation-routes';
import { openConversationDraft } from './ui-configuration/registrations/agent-conversation/empty-draft-tab';
import type { IUiConfigurationService, UITab } from './ui-configuration/ui-configuration.interface';
import { useTabShortcuts } from './ui-configuration/views/use-tab-shortcuts';

type ProjectPickerSource = 'shortcut' | 'sidebar' | 'command-palette';
type ProjectPickerMode = 'navigate' | 'new-tab';

interface ProjectPickerState {
  readonly open: boolean;
  readonly source: ProjectPickerSource;
  readonly mode: ProjectPickerMode;
  readonly preferredCwd?: string;
}

export interface UseAppDialogsOptions {
  readonly configuration: IUiConfigurationService;
  readonly conversations: IAgentConversationService;
  readonly active: UITab | undefined;
  readonly isConversationRoute: boolean;
  readonly showSidebarToggle?: boolean;
  readonly projectFilter: string | undefined;
  readonly panelId: string;
  readonly toggleSidebar: () => void;
}

export function useAppDialogs({
  configuration,
  conversations,
  active,
  isConversationRoute,
  showSidebarToggle,
  projectFilter,
  panelId,
  toggleSidebar,
}: UseAppDialogsOptions) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [pickerState, setPickerState] = useState<ProjectPickerState>({
    open: false,
    source: 'shortcut',
    mode: 'new-tab',
  });
  const restoreFocus = useRef<HTMLElement | null>(null);
  const skipSearchCloseFocus = useRef(false);
  const skipPickerCloseFocus = useRef<'none' | 'transition' | 'confirm'>('none');

  const captureRestoreFocus = usePersistCallback(() => {
    if (!searchOpen && !pickerState.open) {
      const focused = document.activeElement;
      restoreFocus.current = focused instanceof HTMLElement ? focused : null;
    }
  });

  const openProjectPicker = usePersistCallback(
    ({
      source,
      mode,
      currentCwd,
    }: {
      readonly source: ProjectPickerSource;
      readonly mode: ProjectPickerMode;
      readonly currentCwd?: string;
    }) => {
      if (source === 'command-palette' || searchOpen) {
        skipSearchCloseFocus.current = true;
        setSearchOpen(false);
      } else {
        captureRestoreFocus();
      }
      skipPickerCloseFocus.current = 'none';
      setPickerState({ open: true, source, mode, preferredCwd: currentCwd });
    },
  );

  const openPickerFromShortcut = usePersistCallback(() =>
    openProjectPicker({ source: 'shortcut', mode: 'new-tab' }),
  );
  const openPickerFromCommandPalette = usePersistCallback(() =>
    openProjectPicker({ source: 'command-palette', mode: 'new-tab' }),
  );
  const openNewConversationPicker = usePersistCallback(
    (options?: OpenNewConversationPickerOptions) =>
      openProjectPicker({
        source: 'sidebar',
        mode: options?.mode ?? 'navigate',
        currentCwd: options?.currentCwd,
      }),
  );

  useTabShortcuts(configuration, {
    dialogOpen: searchOpen || pickerState.open,
    onToggleSidebar: (showSidebarToggle ?? isConversationRoute) ? toggleSidebar : undefined,
    onNewConversation: openPickerFromShortcut,
  });

  const changeSearch = usePersistCallback((next: boolean) => {
    if (next) {
      if (pickerState.open) {
        skipPickerCloseFocus.current = 'transition';
        setPickerState((current) => ({ ...current, open: false }));
      } else {
        captureRestoreFocus();
      }
      skipSearchCloseFocus.current = false;
    }
    setSearchOpen(next);
  });
  const openSearch = usePersistCallback(() => changeSearch(true));
  const closeSearch = usePersistCallback((event: Event) => {
    if (skipSearchCloseFocus.current) {
      skipSearchCloseFocus.current = false;
      event.preventDefault();
      return;
    }
    const target = restoreFocus.current;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus();
    }
    restoreFocus.current = null;
  });

  const changePickerOpen = usePersistCallback((next: boolean) => {
    if (!next) {
      setPickerState((current) => ({ ...current, open: false }));
    }
  });
  const backFromPicker = usePersistCallback(() => {
    skipPickerCloseFocus.current = 'transition';
    setPickerState((current) => ({ ...current, open: false }));
    skipSearchCloseFocus.current = false;
    setSearchOpen(true);
  });
  const selectProjectFromPicker = usePersistCallback((directory: string | undefined) => {
    skipPickerCloseFocus.current = 'confirm';
    restoreFocus.current = null;
    openConversationDraft(configuration, conversations, directory, pickerState.mode);
    setPickerState((current) => ({ ...current, open: false }));
  });
  const closePicker = usePersistCallback((event: Event) => {
    const mode = skipPickerCloseFocus.current;
    skipPickerCloseFocus.current = 'none';
    if (mode === 'transition') {
      event.preventDefault();
      return;
    }
    if (mode === 'confirm') {
      event.preventDefault();
      const focusComposer = () => {
        const panel = document.getElementById(panelId);
        const composer = panel?.querySelector<HTMLTextAreaElement>('textarea:not([disabled])');
        composer?.focus();
        return Boolean(composer);
      };
      if (!focusComposer()) {
        window.requestAnimationFrame(focusComposer);
      }
      return;
    }
    const target = restoreFocus.current;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus();
    }
    restoreFocus.current = null;
  });

  const activeConversationId =
    active?.pageId === conversationRoutes.detail ? active.params.conversationId : undefined;
  const activeSummary = activeConversationId
    ? conversations.list.summaries.get(activeConversationId)
    : undefined;
  let activeDraftKey: string | undefined;
  if (active?.pageId === conversationRoutes.draft) {
    activeDraftKey = active.params.draftKey;
  } else if (active?.pageId === conversationRoutes.list) {
    const scope = configuration.getTabScope(active.id);
    activeDraftKey = scope ? conversations.landingDraftKey(scope) : undefined;
  }
  const activeDraft = activeDraftKey ? conversations.draft(activeDraftKey) : undefined;

  return {
    searchOpen,
    openSearch,
    changeSearch,
    closeSearch,
    pickerOpen: pickerState.open,
    canReturnToSearch: pickerState.source === 'command-palette',
    openNewConversationPicker,
    openPickerFromCommandPalette,
    changePickerOpen,
    backFromPicker,
    selectProjectFromPicker,
    closePicker,
    currentProjectId: projectFilter ?? activeSummary?.projectId,
    currentCwd: pickerState.preferredCwd ?? activeSummary?.cwd ?? activeDraft?.cwd,
  };
}
