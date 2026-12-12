import {
  type FocusEvent,
  type MouseEvent,
  memo,
  type SyntheticEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import {
  type ConversationLocatorItem,
  ConversationNavigatorList,
} from './conversation-navigator-list';

export interface ConversationTurnNavigatorProps {
  items: readonly ConversationLocatorItem[];
  activeId?: string;
  onLocate: (id: string, focusItem: boolean) => void;
}

export const ConversationTurnNavigator = memo(function ConversationTurnNavigator({
  items,
  activeId,
  onLocate,
}: ConversationTurnNavigatorProps) {
  const t = useTranslator(uiMessages);
  const [previewId, setPreviewId] = useState<string>();
  const [railPreviewId, setRailPreviewId] = useState<string>();
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const railRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previewItems = useMemo(
    () => items.filter(({ id }) => id === previewId),
    [items, previewId],
  );
  const open = previewItems.length > 0;

  const cancelClose = usePersistCallback(() => clearTimeout(closeTimer.current));
  const close = usePersistCallback(() => {
    cancelClose();
    setPreviewId(undefined);
  });
  const closeSoon = usePersistCallback(() => {
    cancelClose();
    closeTimer.current = setTimeout(close, 120);
  });
  const previewFromRail = usePersistCallback((event: SyntheticEvent<HTMLButtonElement>) => {
    cancelClose();
    const id = event.currentTarget.dataset.locateTurn;
    setRailPreviewId(id);
    setPreviewId(id);
  });
  const previewFromPanel = usePersistCallback((event: SyntheticEvent<HTMLButtonElement>) => {
    cancelClose();
    setPreviewId(event.currentTarget.dataset.locateTurn);
  });
  const handleBlur = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      close();
    }
  });
  const selectTurn = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.locateTurn;
    if (id !== undefined) {
      const fromKeyboard = event.detail === 0;
      if (fromKeyboard) {
        close();
      }
      onLocate(id, fromKeyboard);
    }
  });
  const handleKeys = usePersistCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      if (panelRef.current?.contains(document.activeElement)) {
        const rail = railRef.current;
        const target =
          rail?.querySelector<HTMLButtonElement>(
            `[data-locate-turn="${CSS.escape(previewId ?? '')}"]`,
          ) ?? rail?.querySelector<HTMLButtonElement>('button[aria-current="true"]');
        target?.focus({ preventScroll: true });
      }
      close();
      event.preventDefault();
      event.stopPropagation();
    }
  });

  useEffect(() => () => clearTimeout(closeTimer.current), []);
  useEffect(() => {
    if (open) {
      document.addEventListener('keydown', handleKeys);
      return () => document.removeEventListener('keydown', handleKeys);
    }
  }, [open]);
  return (
    <nav
      aria-label={t('conversationTurnsLabel')}
      className="baton-conversation pointer-events-none absolute inset-y-0 start-0 end-1.5 z-10 flex items-center justify-end"
      onBlur={handleBlur}
      onMouseEnter={cancelClose}
      onMouseLeave={closeSoon}
    >
      <ConversationNavigatorList
        kind="rail"
        items={items}
        activeId={activeId}
        anchorId={activeId}
        viewportRef={railRef}
        onPreview={previewFromRail}
        onSelect={selectTurn}
      />
      {open && (
        <ConversationNavigatorList
          kind="preview"
          items={previewItems}
          activeId={activeId}
          anchorId={railPreviewId}
          previewId={previewId}
          viewportRef={panelRef}
          onPreview={previewFromPanel}
          onSelect={selectTurn}
        />
      )}
    </nav>
  );
});
