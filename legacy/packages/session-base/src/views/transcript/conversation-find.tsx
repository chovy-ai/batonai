import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, SearchInput, Tooltip, TooltipProvider } from '@batonai/ui/components';
import { ChevronDown, ChevronUp, Search, X } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';
import {
  type ConversationFindMatch,
  conversationFindMatches,
  conversationFindPattern,
  sameFindMatch,
} from './conversation-find-matches';

export interface ConversationFindLocation {
  readonly match: ConversationFindMatch;
  readonly pattern: RegExp;
}

export const ConversationFind = observer(function ConversationFind({
  sessionKey,
  turnIds,
  onOpen,
  onLocate,
}: {
  readonly sessionKey: string;
  readonly turnIds: readonly string[];
  readonly onOpen: () => void;
  readonly onLocate: (location?: ConversationFindLocation) => void;
}) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ConversationFindMatch>();
  const pattern = useMemo(() => conversationFindPattern(query), [query]);
  const conversation = service.session(sessionKey);
  const matches = open ? conversationFindMatches(conversation, turnIds, pattern) : [];
  const index = matches.findIndex((match) => sameFindMatch(match, selected));
  const select = usePersistCallback(
    (match?: ConversationFindMatch, nextPattern: RegExp | undefined = pattern) => {
      setSelected(match);
      onLocate(match && nextPattern ? { match, pattern: nextPattern } : undefined);
    },
  );
  const changeQuery = usePersistCallback((value: string) => {
    setQuery(value);
    const nextPattern = conversationFindPattern(value);
    const first = conversationFindMatches(conversation, turnIds, nextPattern)[0];
    select(first, nextPattern);
  });
  const step = usePersistCallback((direction: -1 | 1) => {
    if (matches.length) {
      const prior = index < 0 && direction === -1 ? 0 : index;
      select(matches[(prior + direction + matches.length) % matches.length]);
    }
  });
  const openFind = usePersistCallback(() => {
    if (open) {
      const input = root.current?.querySelector('input');
      input?.focus({ preventScroll: true });
      input?.select();
      return;
    }
    if (document.activeElement instanceof HTMLElement) {
      previousFocus.current = document.activeElement;
    }
    onOpen();
    select(conversationFindMatches(conversation, turnIds, pattern)[0]);
    setOpen(true);
  });
  const closeFind = usePersistCallback(() => {
    setOpen(false);
    select();
    const previous = previousFocus.current;
    const fallback = trigger.current;
    (previous?.isConnected ? previous : fallback)?.focus({ preventScroll: true });
    previousFocus.current = null;
  });
  const shortcut = usePersistCallback((event: KeyboardEvent) => {
    if (
      event.key.toLowerCase() === 'f' &&
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      !event.isComposing &&
      !event.defaultPrevented
    ) {
      event.preventDefault();
      openFind();
    }
  });
  useEffect(() => {
    const layout = root.current?.closest<HTMLElement>('[data-slot="agent-conversation"]');
    layout?.addEventListener('keydown', shortcut);
    return () => layout?.removeEventListener('keydown', shortcut);
  }, []);
  const handleKeys = usePersistCallback((event: ReactKeyboardEvent) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeFind();
    } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    }
  });
  const previous = usePersistCallback(() => step(-1));
  const next = usePersistCallback(() => step(1));
  const label = t('findLoadedMessages');
  return (
    <TooltipProvider>
      <div
        ref={root}
        data-slot="conversation-find"
        className="pointer-events-none absolute inset-x-2 top-1.5 z-20 flex justify-end [&>*]:pointer-events-auto"
      >
        <div className={open ? 'sr-only' : '[&>button]:bg-background'}>
          <Button
            ref={trigger}
            aria-label={label}
            aria-keyshortcuts="Meta+F Control+F"
            aria-expanded={open}
            tabIndex={open ? -1 : undefined}
            variant="ghost"
            size="icon-xs"
            onClick={openFind}
          >
            <Search aria-hidden="true" />
          </Button>
        </div>
        {open && (
          <search
            aria-label={label}
            className="flex max-w-full items-center gap-1 rounded-md bg-popover p-1 text-popover-foreground shadow-menu"
            onKeyDownCapture={handleKeys}
          >
            <div className="w-48 min-w-0">
              <SearchInput
                aria-label={label}
                placeholder={label}
                value={query}
                onValueChange={changeQuery}
                autoFocus
                size="compact"
              />
            </div>
            {pattern && (
              <span role="status" className="shrink-0 px-0.5 text-caption tabular-nums">
                {matches.length === 0 ? t('findNoMatch') : `${index + 1}/${matches.length}`}
              </span>
            )}
            <Tooltip content={t('findPreviousMatch')}>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('findPreviousMatch')}
                disabled={!matches.length}
                onClick={previous}
              >
                <ChevronUp aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip content={t('findNextMatch')}>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={t('findNextMatch')}
                disabled={!matches.length}
                onClick={next}
              >
                <ChevronDown aria-hidden="true" />
              </Button>
            </Tooltip>
            <Button size="icon-xs" variant="ghost" aria-label={t('findClose')} onClick={closeFind}>
              <X aria-hidden="true" />
            </Button>
          </search>
        )}
      </div>
    </TooltipProvider>
  );
});
