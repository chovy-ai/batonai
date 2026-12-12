import {
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Quote } from '../../icons';
import { Button } from '../button/button';
import {
  ASSISTANT_CITATION_MAX_TEXT_LENGTH,
  type AssistantCitation,
  type AssistantCitationSourceAnchor,
} from './assistant-citation-types';
import {
  evaluatePendingSelection,
  type PendingSelection,
  shouldFocusToolbarOnTab,
} from './assistant-selection-toolbar-helpers';

export type AssistantCiteCallback =
  | ((citation: AssistantCitation, sourceAnchor: AssistantCitationSourceAnchor) => boolean)
  | ((citation: AssistantCitation, sourceAnchor: AssistantCitationSourceAnchor) => void);

export interface AssistantSelectionToolbarProps {
  readonly viewport: HTMLElement | null;
  readonly citeLabel?: string;
  readonly shortenLabel?: string;
  readonly onCite: AssistantCiteCallback;
}

export const AssistantSelectionToolbar = memo(function AssistantSelectionToolbar({
  viewport,
  citeLabel = 'Cite',
  shortenLabel = 'Shorten selection',
  onCite,
}: AssistantSelectionToolbarProps) {
  const [selection, setSelection] = useState<PendingSelection | null>(null);
  const toolbarRef = useRef<HTMLButtonElement | null>(null);
  const pointerDownRef = useRef(false);

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar || !selection) {
      return;
    }
    const rect = toolbar.getBoundingClientRect();
    const x = Math.max(8, Math.min(selection.position.x, window.innerWidth - rect.width - 8));
    const y = Math.max(8, Math.min(selection.position.y, window.innerHeight - rect.height - 8));
    toolbar.style.left = `${x}px`;
    toolbar.style.top = `${y}px`;
  }, [selection]);

  useEffect(() => {
    if (!viewport) {
      setSelection(null);
      return;
    }

    const evaluate = () => {
      if (!pointerDownRef.current) {
        setSelection(evaluatePendingSelection(viewport));
      }
    };
    const handlePointerDown = (event: globalThis.PointerEvent) => {
      if (toolbarRef.current?.contains(event.target as Node)) {
        return;
      }
      pointerDownRef.current = true;
      setSelection(null);
    };
    const handlePointerUp = () => {
      pointerDownRef.current = false;
      window.requestAnimationFrame(evaluate);
    };
    const handleScroll = () => setSelection(null);
    const handleTabFocus = (event: globalThis.KeyboardEvent) => {
      const toolbar = toolbarRef.current;
      if (shouldFocusToolbarOnTab(event, toolbar)) {
        event.preventDefault();
        toolbar.focus({ preventScroll: true });
      }
    };

    viewport.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    viewport.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('selectionchange', evaluate);
    document.addEventListener('keydown', handleTabFocus, true);

    return () => {
      viewport.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      viewport.removeEventListener('scroll', handleScroll);
      document.removeEventListener('selectionchange', evaluate);
      document.removeEventListener('keydown', handleTabFocus, true);
    };
  }, [viewport]);

  const handlePointerDownButton = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
  });

  const handleCite = usePersistCallback(() => {
    if (!selection || selection.citation.text.length > ASSISTANT_CITATION_MAX_TEXT_LENGTH) {
      return;
    }
    const result = onCite(selection.citation, selection.sourceAnchor);
    if (result === false) {
      return;
    }
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      setSelection(null);
    }
  });

  const toolbarStyle = useMemo(
    () => (selection ? { left: selection.position.x, top: selection.position.y } : undefined),
    [selection],
  );

  if (!selection || typeof document === 'undefined') {
    return null;
  }

  const tooLong = selection.citation.text.length > ASSISTANT_CITATION_MAX_TEXT_LENGTH;

  return createPortal(
    <Button
      ref={toolbarRef}
      type="button"
      size="xs"
      variant="glass"
      disabled={tooLong}
      aria-label={tooLong ? shortenLabel : citeLabel}
      className="fixed z-50 max-w-[calc(100vw-1rem)]"
      style={toolbarStyle}
      onPointerDown={handlePointerDownButton}
      onClick={handleCite}
      onKeyDown={handleKeyDown}
    >
      <Quote aria-hidden className="size-3.5" />
      <span>{tooLong ? shortenLabel : citeLabel}</span>
    </Button>,
    document.body,
  );
});
