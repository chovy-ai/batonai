import { useService } from '@batonai/bedrock/di/react';
import { IConversationListService } from '@batonai/feature-conversation-list';
import { usePersistCallback } from '@batonai/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { IDesktopBridgeService } from '../../desktop-bridge/desktop-bridge.interface';
import { IShellService } from '../shell.interface';

function consumeKeyEvent(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function handleAltPanelShortcut(event: KeyboardEvent, key: string, shell: IShellService): void {
  if (key === 'b') {
    consumeKeyEvent(event);
    shell.toggleRightPanel();
  } else if (key === 'e') {
    consumeKeyEvent(event);
    if (!shell.model.rightPanelOpen) {
      shell.openRightPanel();
    }
    shell.toggleRightPanelMaximized();
  }
}

function handleModPanelShortcut(event: KeyboardEvent, key: string, shell: IShellService): void {
  if (key === 'd') {
    consumeKeyEvent(event);
    if (shell.model.rightPanelOpen && shell.model.rightPanelActiveSurfaceId === 'diff') {
      shell.closeSurface('diff');
    } else {
      shell.openSurface({ id: 'diff', kind: 'diff' });
    }
    return;
  }
  if (!shell.model.rightPanelOpen) {
    return;
  }
  if (key === 't') {
    consumeKeyEvent(event);
    shell.requestAddSurfaceMenu();
  } else if (key === 'w' && shell.model.rightPanelActiveSurfaceId) {
    consumeKeyEvent(event);
    shell.closeSurface(shell.model.rightPanelActiveSurfaceId);
  }
}

function handleRightPanelShortcut(
  event: KeyboardEvent,
  isMac: boolean,
  shell: IShellService,
): void {
  const mod = isMac ? event.metaKey : event.ctrlKey;
  if (event.isComposing || !mod) {
    return;
  }
  const key = event.key.toLowerCase();
  if (event.altKey && !event.shiftKey) {
    handleAltPanelShortcut(event, key, shell);
  } else if (!event.altKey && event.shiftKey && key === 't') {
    consumeKeyEvent(event);
    shell.reopenLastClosedSurface();
  } else if (!event.altKey && !event.shiftKey) {
    handleModPanelShortcut(event, key, shell);
  }
}

export function useAppShellState() {
  const shell = useService(IShellService);
  const conversationList = useService(IConversationListService);
  const desktopBridge = useService(IDesktopBridgeService);
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();

  const historyRef = useRef({ index: 0, keys: [location.key] });
  const [historyNav, setHistoryNav] = useState({ canBack: false, canForward: false });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 980px)').matches
      : false,
  );
  const isMac = desktopBridge.getPlatform?.() === 'darwin';

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia('(max-width: 980px)');
    const sync = () => setIsCompact(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const history = historyRef.current;
    if (navigationType === 'PUSH') {
      history.keys = [...history.keys.slice(0, history.index + 1), location.key];
      history.index = history.keys.length - 1;
    } else if (navigationType === 'REPLACE') {
      history.keys[history.index] = location.key;
    } else if (navigationType === 'POP') {
      const found = history.keys.indexOf(location.key);
      if (found >= 0) {
        history.index = found;
      }
    }
    setHistoryNav({
      canBack: history.index > 0,
      canForward: history.index < history.keys.length - 1,
    });
  }, [location.key, navigationType]);

  useEffect(() => {
    let active = true;
    void (desktopBridge.getWindowFullscreenState?.() ?? Promise.resolve(false)).then((value) => {
      if (active) {
        setIsFullscreen(value);
      }
    });
    const unsub = desktopBridge.onWindowFullscreenStateChange?.(setIsFullscreen) ?? (() => {});
    return () => {
      active = false;
      unsub();
    };
  }, [desktopBridge]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const onKeyDownCapture = (event: KeyboardEvent) =>
      handleRightPanelShortcut(event, isMac, shell);
    window.addEventListener('keydown', onKeyDownCapture, true);
    return () => window.removeEventListener('keydown', onKeyDownCapture, true);
  }, [isMac, shell]);

  const goBack = usePersistCallback(() => {
    if (historyNav.canBack) {
      void navigate(-1);
    }
  });
  const goForward = usePersistCallback(() => {
    if (historyNav.canForward) {
      void navigate(1);
    }
  });
  const openTarget = usePersistCallback((entry: { kind: 'draft' | 'conversation'; id: string }) => {
    conversationList.setActiveSelection(
      entry.kind === 'draft' ? { draftId: entry.id } : { conversationId: entry.id },
    );
    void navigate(entry.kind === 'draft' ? `/draft/${entry.id}` : `/c/${entry.id}`);
  });

  const shortcuts = useMemo(
    () => ({
      isMac,
      onToggleCommandPalette: () => shell.setCommandPaletteOpen(!shell.model.commandPaletteOpen),
      onToggleSidebar: () => shell.toggleSidebar(),
      onNewConversation: () => void navigate(`/draft/${conversationList.createDraft().draftId}`),
      onNavigateBack: historyNav.canBack ? goBack : undefined,
      onNavigateForward: historyNav.canForward ? goForward : undefined,
      onJumpHintsChange: (visible: boolean) => shell.setJumpHintsVisible(visible),
      onJumpToIndex: (index: number) => {
        const entry = conversationList.model.visibleNavigationItems[index];
        if (entry) {
          openTarget(entry);
        }
      },
      onStepConversation: (direction: 'up' | 'down') => {
        const items = conversationList.model.visibleNavigationItems;
        if (items.length === 0) {
          return;
        }
        const currentId =
          conversationList.model.activeConversationId ?? conversationList.model.activeDraftId;
        const delta = direction === 'down' ? 1 : -1;
        const next =
          items[
            (items.findIndex((item) => item.id === currentId) + delta + items.length) % items.length
          ];
        if (next) {
          openTarget(next);
        }
      },
      onRenameActive: () => {
        if (conversationList.model.activeConversationId) {
          shell.requestRenameConversation(conversationList.model.activeConversationId);
        }
      },
      onUndoArchive: () => {
        if (conversationList.model.undoNotice) {
          void conversationList.undoLastArchive();
        }
      },
    }),
    [conversationList, historyNav.canBack, historyNav.canForward, isMac, navigate, shell],
  );

  return {
    shell,
    conversationList,
    navigate,
    historyNav,
    isFullscreen,
    isCompact,
    isMac,
    goBack,
    goForward,
    shortcuts,
  };
}
