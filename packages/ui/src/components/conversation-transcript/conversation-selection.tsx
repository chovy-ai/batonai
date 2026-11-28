import { memo, type ReactNode, useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { GitFork, Quote } from '../../icons';
import { Button } from '../button/button';
import { CopyButton } from '../copy-button/copy-button';
import { Popover } from '../popover/popover';

function selectedMessage(root: HTMLElement, selection: Selection | null) {
  if (!selection || selection.isCollapsed || !selection.rangeCount) {
    return undefined;
  }
  const range = selection.getRangeAt(0);
  const element = (node: Node) => (node instanceof Element ? node : node.parentElement);
  const selector = '[data-slot="conversation-message"]';
  const start = element(range.startContainer)?.closest(selector);
  const end = element(range.endContainer)?.closest(selector);
  return start && start === end && root.contains(start)
    ? { range, contextElement: start }
    : undefined;
}

export const ConversationSelection = memo(function ConversationSelection({
  children,
  onQuote,
  onSide,
}: {
  children: ReactNode;
  onQuote?: (text: string) => void;
  onSide?: (text: string, contextElement: Element) => void;
}) {
  const t = useTranslator(uiMessages);
  const transcript = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ getBoundingClientRect(): DOMRect; contextElement: Element }>(null);
  const [text, setText] = useState('');
  const close = usePersistCallback(() => setText(''));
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
    const match = root && selectedMessage(root, selection);
    if (!match) {
      close();
      return;
    }
    anchor.current = {
      contextElement: match.contextElement,
      getBoundingClientRect: () => match.range.getBoundingClientRect(),
    };
    setText(selection?.toString().trim() ?? '');
  });
  const watchKeyboard = usePersistCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      close();
    } else if (event.shiftKey) {
      read(event);
    }
  });
  const confirm = usePersistCallback(() => {
    transcript.current?.ownerDocument.getSelection()?.removeAllRanges();
    close();
    onQuote?.(text);
  });
  const discuss = usePersistCallback(() => {
    const context = anchor.current?.contextElement;
    if (context) {
      onSide?.(text, context);
    }
    transcript.current?.ownerDocument.getSelection()?.removeAllRanges();
    close();
  });
  const keepFocus = usePersistCallback((event: Event) => event.preventDefault());
  const preserveSelection = usePersistCallback((event: { preventDefault(): void }) => {
    event.preventDefault();
  });
  useEffect(() => {
    const doc = transcript.current?.ownerDocument;
    if (!doc) {
      return;
    }
    doc.addEventListener('pointerup', read);
    doc.addEventListener('keyup', watchKeyboard);
    doc.addEventListener('scroll', close, true);
    return () => {
      doc.removeEventListener('pointerup', read);
      doc.removeEventListener('keyup', watchKeyboard);
      doc.removeEventListener('scroll', close, true);
    };
  }, []);

  return (
    <div ref={transcript} className="flex size-full min-h-0 min-w-0 flex-col">
      {children}
      <Popover
        label={t('conversationSelectionActions')}
        open={Boolean(text)}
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
          className="baton-conversation flex h-8 w-max min-w-71.5 items-center gap-1 px-1.25 [&_[data-slot=button]]:h-6.5 [&_[data-slot=button]]:w-[calc-size(max-content,round(nearest,size,1px))] [&_[data-slot=button]]:justify-start [&_[data-slot=button]]:gap-1.5 [&_[data-slot=button]]:px-2.25 [&_[data-slot=button]_svg:not([class*=size-])]:size-3.5 [&_[data-slot=button]]:text-stream-action [&_[data-slot=copy-button]_button]:font-medium [&_[data-slot=copy-button]_svg]:text-muted-foreground [&_[data-slot=copy-button]_button>span]:-translate-y-[1.2px]"
          onPointerDown={preserveSelection}
        >
          <CopyButton
            value={text}
            label={t('conversationCopySelectedText')}
            text={t('copy')}
            onCopied={close}
          />
          {onQuote && (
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
