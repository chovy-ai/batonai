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
import { useTranslator } from '../../i18n/use-i18n';
import type { CommandOption } from '../command/command';
import type { ConversationComposerProps } from './conversation-composer-types';

interface ReferenceQuery {
  draft: string;
  start: number;
  end: number;
  search: string;
}

function findQuery(draft: string, start: number, end: number): ReferenceQuery | null {
  if (start !== end) {
    return null;
  }
  const match = /(?:^|[\s([（【])[@＠]([^\s@＠]*)$/.exec(draft.slice(0, end));
  const search = match?.[1];
  return search === undefined ? null : { draft, start: end - search.length - 1, end, search };
}

function groupMatches(options: readonly CommandOption[], search: string) {
  const groups = new Map<string | undefined, CommandOption[]>();
  for (const option of options) {
    const { label, description, keywords } = option;
    const group = option.group || undefined;
    const terms = [label, description, ...(keywords ?? [])];
    if (search && !terms.some((term) => term?.toLowerCase().includes(search))) {
      continue;
    }
    const matches = groups.get(group);
    if (matches) {
      matches.push(option);
    } else {
      groups.set(group, [option]);
    }
  }
  let index = 0;
  return Array.from(groups, ([label, matches]) => ({
    label,
    entries: matches.map((item) => ({ item, index: index++ })),
  }));
}

export function useComposerReferences({
  editorRef,
  references,
  onReferenceSelect,
  value,
  onValueChange,
  readOnly,
}: Pick<
  ConversationComposerProps,
  'references' | 'value' | 'onValueChange' | 'onReferenceSelect' | 'readOnly'
> & {
  editorRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useTranslator(uiMessages);
  const [query, setQuery] = useState<ReferenceQuery | null>(null);
  const [category, setCategory] = useState('');
  const [highlight, setHighlight] = useState<string>();
  const [limit, setLimit] = useState(3);
  const composing = useRef(false);
  const nextCaret = useRef<{ value: string; offset: number } | null>(null);
  const listId = useId();
  const categories = useMemo(() => {
    if (!references) {
      return [];
    }
    return 'categories' in references
      ? references.categories
      : [
          {
            value: 'references',
            label: t('composerReferenceDefaultCategory'),
            options: references,
          },
        ];
  }, [references, t]);
  const activeCategory = categories.find((item) => item.value === category) ?? categories[0];
  const activeQuery = !readOnly && activeCategory && query?.draft === value ? query : null;
  const search = activeQuery?.search.toLowerCase() ?? '';
  const matches = useMemo(
    () => groupMatches(activeCategory?.options ?? [], search),
    [activeCategory, search],
  );
  const groups = useMemo(() => {
    const primary = matches.flatMap(({ entries }) => entries.map(({ item }) => item));
    return groupMatches(
      [...primary.slice(0, limit), ...(activeCategory?.relatedOptions ?? [])],
      search,
    );
  }, [matches, activeCategory, search, limit]);
  const hasMore = matches.reduce((total, group) => total + group.entries.length, 0) > limit;
  const showMore = usePersistCallback(() => setLimit((count) => count + 3));
  const enabled = useMemo(
    () => groups.flatMap(({ entries }) => entries.filter(({ item }) => !item.disabled)),
    [groups],
  );
  const selected = enabled.find(({ item }) => item.value === highlight) ?? enabled[0];
  const activeOptionId = selected ? `${listId}-${selected.index}` : undefined;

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
    setLimit(3);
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
  const onOpenChange = usePersistCallback((open: boolean) => {
    const editor = editorRef.current;
    if (!open || !editor || readOnly) {
      close();
      return;
    }
    const before = editor.value.slice(0, editor.selectionStart);
    const prefix = before && !/[\s([（【]$/.test(before) ? `${before} ` : before;
    const offset = prefix.length + 1;
    const draft = `${prefix}@${editor.value.slice(editor.selectionEnd)}`;
    focusEditor();
    setCategory('');
    setHighlight(undefined);
    setQuery(findQuery(draft, offset, offset));
    applyEdit(draft, offset);
  });
  const updateQuery = usePersistCallback((editor: HTMLTextAreaElement) => {
    if (!readOnly && activeCategory && !composing.current && !nextCaret.current) {
      const next = findQuery(editor.value, editor.selectionStart, editor.selectionEnd);
      if (next && !activeQuery) {
        setCategory('');
      }
      if (next?.search !== activeQuery?.search || next?.start !== activeQuery?.start) {
        setHighlight(undefined);
        setLimit(3);
      }
      setQuery(next);
    }
  });
  const onChange = usePersistCallback((event: ChangeEvent<HTMLTextAreaElement>) => {
    onValueChange(event.currentTarget.value);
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
  const selectCategory = usePersistCallback((next: string) => {
    setCategory(next);
    setLimit(3);
    setHighlight(undefined);
  });
  const selectOption = usePersistCallback((id: string) => {
    const option = enabled.find(({ item }) => item.value === id)?.item;
    if (!activeQuery || !option) {
      return;
    }
    const { draft, start, end } = activeQuery;
    const after = draft.slice(end);
    const inserted = `${draft.slice(0, start)}@${option.label}`;
    const separator = /^\s/.test(after) ? '' : ' ';
    close();
    focusEditor();
    const text = inserted + separator + after;
    const offset = inserted.length + 1;
    if (onReferenceSelect) {
      if (text !== value) {
        nextCaret.current = { value: text, offset };
      }
      onReferenceSelect({ id, label: option.label, offset: start, text });
    } else {
      applyEdit(text, offset);
    }
  });
  function moveCategory(direction: number) {
    const index = categories.findIndex((item) => item.value === activeCategory?.value);
    const next = categories[(index + direction + categories.length) % categories.length];
    if (next) {
      selectCategory(next.value);
    }
  }

  function moveHighlight(direction: number) {
    if (selected) {
      const index = enabled.indexOf(selected);
      setHighlight(enabled[(index + direction + enabled.length) % enabled.length]?.item.value);
    }
  }

  function handleNavigation(event: KeyboardEvent<HTMLTextAreaElement>) {
    const { key } = event;
    switch (key) {
      case 'Escape':
        event.preventDefault();
        close();
        break;
      case 'Tab':
      case 'ArrowLeft':
      case 'ArrowRight':
        event.preventDefault();
        moveCategory(key === 'ArrowLeft' || event.shiftKey ? -1 : 1);
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        event.preventDefault();
        moveHighlight(key === 'ArrowUp' ? -1 : 1);
        break;
    }
  }

  const onKeyDown = usePersistCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!activeQuery || composing.current || event.nativeEvent.isComposing || event.altKey) {
      return;
    }
    const { key } = event;
    const command = event.metaKey || event.ctrlKey;
    if (key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (selected && !command) {
        selectOption(selected.item.value);
      }
    } else if (!command && (!event.shiftKey || key === 'Tab')) {
      handleNavigation(event);
    }
  });

  return {
    open: activeQuery !== null,
    listId,
    activeOptionId,
    categories,
    category: activeCategory?.value ?? '',
    groups,
    hasMore,
    showMore,
    onOpenChange,
    selectCategory,
    selectOption,
    onChange,
    onSelect,
    onKeyDown,
    onCompositionStart,
    onCompositionEnd,
  };
}
