import { memo, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { GitFork, Quote } from '../../icons';
import { Button } from '../button/button';
import { CopyButton } from '../copy-button/copy-button';
import { Popover } from '../popover/popover';

import { readConversationSelection } from './read-conversation-selection';

export const ConversationSelection = memo(function ConversationSelection({
  children,
  onQuote,
  onSide,
  transcriptRef,
}: {
  children: ReactNode;
  onQuote?: (text: string, source: HTMLElement) => void;
  onSide?: (text: string, contextElement: Element) => void;
  transcriptRef?: RefObject<HTMLDivElement | null>;
}) {
  const t = useTranslator(uiMessages);
  const localTranscript = useRef<HTMLDivElement>(null);
  const transcript = transcriptRef ?? localTranscript;
  const toolbar = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ getBoundingClientRect(): DOMRect; contextElement: Element }>(null);
  const [selected, setSelected] = useState<{ text: string; source?: HTMLElement }>();
  const close = usePersistCallback(() => setSelected(undefined));
  const read = usePersistCallback((event: Event) => {
    if (event.target instanceof Node && toolbar.current?.contains(event.target)) {
      return;
    }
    const root = transcript.current;
    // Buttons outside the transcript preserve the browser selection. Their
    // pointerup must not reopen a toolbar already dismissed on pointerdown.
    if (
      !root ||
      (event.type === 'pointerup' && event.target instanceof Node && !root.contains(event.target))
    ) {
      close();
      return;
    }
    const selection = root.ownerDocument.getSelection();
    const match = readConversationSelection(root, selection);
    const text = selection?.toString().trim();
    if (!match || !text) {
      close();
      return;
    }
    anchor.current = {
      contextElement: match.contextElement,
      getBoundingClientRect: () => match.range.getBoundingClientRect(),
    };
    setSelected({ text, source: match.source });
  });
  const watchKeyboard = usePersistCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      close();
    } else if (event.shiftKey) {
      read(event);
    }
  });
  const confirm = usePersistCallback(() => {
    if (
      !selected?.source ||
      !transcript.current?.contains(selected.source) ||
      !selected.source.getClientRects().length
    ) {
      close();
      return;
    }
    transcript.current?.ownerDocument.getSelection()?.removeAllRanges();
    close();
    onQuote?.(selected.text, selected.source);
  });
  const discuss = usePersistCallback(() => {
    const context = anchor.current?.contextElement;
    if (selected && context && transcript.current?.contains(context)) {
      onSide?.(selected.text, context);
    }
    transcript.current?.ownerDocument.getSelection()?.removeAllRanges();
    close();
  });
  const keepFocus = usePersistCallback((event: Event) => event.preventDefault());
  const preserveSelection = usePersistCallback((event: { preventDefault(): void }) => {
    event.preventDefault();
  });
  const focusToolbar = usePersistCallback((event: KeyboardEvent) => {
    const actions = toolbar.current;
    if (
      actions &&
      event.key === 'Tab' &&
      !event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.isComposing &&
      !event.defaultPrevented &&
      event.target instanceof Node &&
      !actions.contains(event.target)
    ) {
      event.preventDefault();
      actions.querySelector('button')?.focus({ preventScroll: true });
    }
  });
  const collapse = usePersistCallback(() => {
    if (transcript.current?.ownerDocument.getSelection()?.isCollapsed) {
      close();
    }
  });
  useEffect(() => {
    const doc = transcript.current?.ownerDocument;
    if (!doc) {
      return;
    }
    doc.addEventListener('pointerup', read);
    doc.addEventListener('keydown', focusToolbar);
    doc.addEventListener('keyup', watchKeyboard);
    doc.addEventListener('selectionchange', collapse);
    doc.addEventListener('scroll', close, true);
    return () => {
      doc.removeEventListener('pointerup', read);
      doc.removeEventListener('keydown', focusToolbar);
      doc.removeEventListener('keyup', watchKeyboard);
      doc.removeEventListener('selectionchange', collapse);
      doc.removeEventListener('scroll', close, true);
    };
  }, [transcript]);

  return (
    <div
      ref={transcript}
      data-slot="conversation-selection"
      className="flex size-full min-h-0 min-w-0 flex-col"
    >
      {children}
      <Popover
        label={t('conversationSelectionActions')}
        open={Boolean(selected)}
        onOpenChange={close}
        anchorRef={anchor}
        trigger={<span hidden />}
        side="top"
        align="center"
        sideOffset={8}
        padding="none"
        elevation="sm"
        onOpenAutoFocus={keepFocus}
        onCloseAutoFocus={keepFocus}
      >
        <div
          ref={toolbar}
          role="toolbar"
          aria-label={t('conversationSelectionActions')}
          className="baton-conversation flex w-max max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 px-1.25 py-0.5"
          onPointerDown={preserveSelection}
        >
          <CopyButton
            value={selected?.text ?? ''}
            label={t('conversationCopySelectedText')}
            text={t('copy')}
            onCopied={close}
          />
          {onQuote && selected?.source && (
            <Button size="xs" variant="selected" onClick={confirm}>
              <Quote size={14} aria-hidden="true" className="size-3.5" />
              <span className="-translate-y-[1.2px]">{t('conversationQuoteSelection')}</span>
            </Button>
          )}
          {onSide && (
            <Button size="xs" variant="ghost" onClick={discuss}>
              <GitFork aria-hidden="true" className="text-muted-foreground" />
              <span className="-translate-y-[1.2px]">{t('conversationDiscussInSide')}</span>
            </Button>
          )}
        </div>
      </Popover>
    </div>
  );
});
