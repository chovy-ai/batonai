import {
  type ChangeEvent,
  type CompositionEvent,
  type KeyboardEvent,
  type RefObject,
  type SyntheticEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import type {
  ComposerSlashCommand,
  ConversationComposerProps,
} from './conversation-composer-types';

interface CommandQuery {
  draft: string;
  start: number;
  end: number;
  search: string;
}

export type SlashCommandCategory = 'all' | 'skill' | 'builtin';

export const slashCommandCategories: readonly { value: SlashCommandCategory; label: string }[] = [
  {
    value: 'all',
    get label() {
      return uiMessages.t('composerSlashCategoryAll');
    },
  },
  {
    value: 'skill',
    get label() {
      return uiMessages.t('composerSlashCategorySkill');
    },
  },
  {
    value: 'builtin',
    get label() {
      return uiMessages.t('composerSlashCategoryBuiltin');
    },
  },
];

function findCommandQuery(draft: string, start: number, end: number): CommandQuery | null {
  if (start !== end) {
    return null;
  }
  const match = /(?:^|[\s([（【])\/([^\s/]*)$/.exec(draft.slice(0, end));
  const search = match?.[1];
  return search === undefined ? null : { draft, start: end - search.length - 1, end, search };
}

export function useComposerCommands({
  editorRef,
  commands,
  onCommandSelect,
  value,
  onValueChange,
  readOnly,
}: Pick<
  ConversationComposerProps,
  'commands' | 'onCommandSelect' | 'value' | 'onValueChange' | 'readOnly'
> & {
  editorRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [query, setQuery] = useState<CommandQuery | null>(null);
  const [category, setCategory] = useState<SlashCommandCategory>('all');
  const [highlight, setHighlight] = useState<string>();
  const [limit, setLimit] = useState(5);
  const composing = useRef(false);
  const nextCaret = useRef<{ value: string; offset: number } | null>(null);
  const listId = useId();

  const available = commands ?? [];
  const hasCommands = available.length > 0;
  const activeQuery = !readOnly && hasCommands && query?.draft === value ? query : null;
  const search = activeQuery?.search.toLowerCase() ?? '';

  const filtered = useMemo(() => {
    const byCategory =
      category === 'all' ? available : available.filter((item) => item.category === category);
    if (!search) {
      return byCategory;
    }
    return byCategory.filter(
      (item) =>
        item.name.toLowerCase().includes(search) ||
        item.description?.toLowerCase().includes(search),
    );
  }, [available, category, search]);

  const visible = useMemo(() => filtered.slice(0, limit), [filtered, limit]);
  const enabled = useMemo(() => visible.filter((item) => !item.disabled), [visible]);
  const selected = enabled.find((item) => item.id === highlight) ?? enabled[0];
  const selectedIndex = selected ? filtered.indexOf(selected) : -1;
  const activeOptionId = selectedIndex >= 0 ? `${listId}-${selectedIndex}` : undefined;

  useLayoutEffect(() => {
    const caret = nextCaret.current;
    nextCaret.current = null;
    if (caret?.value === value) {
      editorRef.current?.setSelectionRange(caret.offset, caret.offset);
    }
  }, [editorRef, value]);

  const focusEditor = usePersistCallback(() => editorRef.current?.focus({ preventScroll: true }));
  const close = usePersistCallback(() => {
    setQuery(null);
    setLimit(5);
    setHighlight(undefined);
  });

  const applyEdit = usePersistCallback((draft: string, offset: number) => {
    if (draft === value) {
      editorRef.current?.setSelectionRange(offset, offset);
    } else {
      nextCaret.current = { value: draft, offset };
      onValueChange(draft);
    }
  });

  const updateQuery = usePersistCallback((editor: HTMLTextAreaElement) => {
    if (!readOnly && hasCommands && !composing.current && !nextCaret.current) {
      const next = findCommandQuery(editor.value, editor.selectionStart, editor.selectionEnd);
      if (next && !activeQuery) {
        setCategory('all');
      }
      if (next?.search !== activeQuery?.search || next?.start !== activeQuery?.start) {
        setHighlight(undefined);
        setLimit(5);
      }
      setQuery(next);
    }
  });

  const onChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    updateQuery(event.currentTarget);
  });

  const onSelect = usePersistCallback((event: SyntheticEvent<HTMLTextAreaElement>) => {
    if (activeQuery) {
      updateQuery(event.currentTarget);
    }
  });

  const onCompositionStart = usePersistCallback(() => {
    composing.current = true;
    close();
  });

  const onCompositionEnd = usePersistCallback((event: CompositionEvent<HTMLTextAreaElement>) => {
    composing.current = false;
    updateQuery(event.currentTarget);
  });

  const onOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      close();
    }
  });

  const selectCategory = usePersistCallback((next: string) => {
    if (next === 'all' || next === 'skill' || next === 'builtin') {
      setCategory(next);
      setLimit(5);
      setHighlight(undefined);
    }
  });

  const selectCommand = usePersistCallback((id: string) => {
    const command = enabled.find((item) => item.id === id);
    if (!activeQuery || !command) {
      return;
    }
    const { draft, start, end } = activeQuery;
    const before = draft.slice(0, start);
    const after = draft.slice(end).replace(/^\s+/, '');
    const stripped = before && after ? `${before}${after}` : `${before.trimEnd()}${after}`;
    close();
    focusEditor();
    if (onCommandSelect) {
      applyEdit(stripped, Math.min(start, stripped.length));
      onCommandSelect(command);
    } else {
      const inserted = `${before}/${command.name} ${after}`;
      applyEdit(inserted, before.length + command.name.length + 2);
    }
  });

  const moveCategory = (direction: number) => {
    const index = slashCommandCategories.findIndex((item) => item.value === category);
    const next =
      slashCommandCategories[
        (index + direction + slashCommandCategories.length) % slashCommandCategories.length
      ];
    if (next) {
      selectCategory(next.value);
    }
  };

  const moveHighlight = (direction: number) => {
    if (selected) {
      const index = enabled.indexOf(selected);
      setHighlight(enabled[(index + direction + enabled.length) % enabled.length]?.id);
    }
  };

  const handleNavKey = (key: string, shiftKey: boolean): boolean => {
    switch (key) {
      case 'Escape':
        close();
        return true;
      case 'Tab':
      case 'ArrowLeft':
      case 'ArrowRight':
        moveCategory(key === 'ArrowLeft' || shiftKey ? -1 : 1);
        return true;
      case 'ArrowUp':
      case 'ArrowDown':
        moveHighlight(key === 'ArrowUp' ? -1 : 1);
        return true;
      default:
        return false;
    }
  };

  const onKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!activeQuery || composing.current || event.nativeEvent.isComposing || event.altKey) {
      return false;
    }
    const { key, shiftKey } = event;
    const command = event.metaKey || event.ctrlKey;
    if (key === 'Enter' && !shiftKey) {
      event.preventDefault();
      if (selected && !command) {
        selectCommand(selected.id);
      }
      return true;
    }
    if (command || (shiftKey && key !== 'Tab')) {
      return false;
    }
    if (handleNavKey(key, shiftKey)) {
      event.preventDefault();
      return true;
    }
    return false;
  });

  return {
    open: activeQuery !== null,
    hasCommands,
    listId,
    activeOptionId,
    category,
    items: visible as readonly ComposerSlashCommand[],
    hasMore: filtered.length > limit,
    showMore: usePersistCallback(() => setLimit((count) => count + 5)),
    onOpenChange,
    selectCategory,
    selectCommand,
    onChange,
    onSelect,
    onKeyDown,
    onCompositionStart,
    onCompositionEnd,
  };
}
