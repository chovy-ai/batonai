import { useService } from '@batonai/bedrock/di/react';
import { IConversationListService } from '@batonai/feature-conversation-list';
import { usePersistCallback } from '@batonai/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import { IDesktopBridgeService } from '../../desktop-bridge/desktop-bridge.interface';
import { IShellService } from '../shell.interface';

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
  const isMac = desktopBridge.getPlatform?.() === 'darwin';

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
    isMac,
    goBack,
    goForward,
    shortcuts,
  };
}
