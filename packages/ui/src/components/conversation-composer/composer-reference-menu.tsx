import {
  type ComponentProps,
  type MouseEvent,
  memo,
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { AtSign } from '../../icons';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Popover } from '../popover/popover';
import { Tabs } from '../tabs/tabs';
import type { useComposerReferences } from './use-composer-references';

type ReferenceMenuProps = ReturnType<typeof useComposerReferences> & {
  disabled: boolean;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  anchorRef: RefObject<HTMLDivElement | null>;
};

type InteractOutsideEvent = Parameters<
  NonNullable<ComponentProps<typeof Popover>['onInteractOutside']>
>[0];

const categoryKeys = ['Tab'] as const;
const optionKeys = ['ArrowUp', 'ArrowDown'] as const;
const keepFocus = (event: Event) => event.preventDefault();

export const ComposerReferenceMenu = memo(function ComposerReferenceMenu({
  disabled,
  editorRef,
  anchorRef,
  open,
  category,
  categories,
  groups,
  listId,
  activeOptionId,
  onOpenChange,
  selectCategory,
  selectOption,
}: ReferenceMenuProps) {
  const t = useTranslator(uiMessages);
  const listRef = useRef<HTMLDivElement>(null);
  const restoreEditorFocus = usePersistCallback(() =>
    editorRef.current?.focus({ preventScroll: true }),
  );
  const keepOpenWhileEditing = usePersistCallback((event: InteractOutsideEvent) => {
    if (event.target === editorRef.current) {
      event.preventDefault();
    }
  });
  const pickOption = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.referenceId;
    if (id !== undefined) {
      selectOption(id);
    }
  });

  const tabs = useMemo(
    () =>
      categories.map(({ value, label }) => ({
        value,
        label,
        content:
          value === category &&
          (groups.length === 0 ? (
            <p role="status" className="px-2 py-3 text-center text-label text-muted-foreground">
              {t('composerNoMatchingReferences')}
            </p>
          ) : (
            <div
              id={listId}
              ref={listRef}
              role="listbox"
              aria-label={label}
              className="baton-scrollbar max-h-52 overflow-y-auto overscroll-contain px-1.5"
            >
              {groups.map(({ label: group, entries }) => (
                <fieldset
                  key={group ?? ''}
                  aria-label={group}
                  className="min-w-0 space-y-0.5 [&>button]:h-7 [&>button]:w-full [&>button]:justify-start"
                >
                  {group && (
                    <p className="px-2 pt-1 pb-0.5 text-micro font-medium text-muted-foreground">
                      {group}
                    </p>
                  )}
                  {entries.map(({ item, index }) => {
                    const optionId = `${listId}-${index}`;
                    const selected = optionId === activeOptionId;
                    return (
                      <Button
                        id={optionId}
                        key={item.value}
                        role="option"
                        aria-selected={selected}
                        aria-description={item.description}
                        variant={selected ? 'selected' : 'ghost'}
                        size="sm"
                        tabIndex={-1}
                        disabled={item.disabled}
                        data-reference-id={item.value}
                        onClick={pickOption}
                      >
                        {item.icon && (
                          <span aria-hidden="true" className="flex shrink-0 text-muted-foreground">
                            {item.icon}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-start text-caption">
                          {item.label}
                        </span>
                        {item.description && (
                          <span className="max-w-44 shrink-0 truncate font-mono text-micro text-muted-foreground">
                            {item.description}
                          </span>
                        )}
                      </Button>
                    );
                  })}
                </fieldset>
              ))}
            </div>
          )),
      })),
    [categories, category, listId, groups, activeOptionId, t],
  );
  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = open && activeOptionId && list?.ownerDocument.getElementById(activeOptionId);
    if (list && selected) {
      const lb = list.getBoundingClientRect();
      const ib = selected.getBoundingClientRect();
      list.scrollTop += Math.min(0, ib.top - lb.top) + Math.max(0, ib.bottom - lb.bottom);
    }
  }, [activeOptionId, open]);

  return (
    <Popover
      label={t('composerInsertReference')}
      side="top"
      padding="none"
      anchorRef={anchorRef}
      matchAnchorWidth
      open={open}
      onOpenChange={onOpenChange}
      onOpenAutoFocus={keepFocus}
      onCloseAutoFocus={keepFocus}
      onInteractOutside={keepOpenWhileEditing}
      trigger={
        <Button
          size="icon-xs"
          variant="subtle"
          aria-label={t('composerInsertReference')}
          disabled={disabled}
        >
          <AtSign aria-hidden="true" />
        </Button>
      }
    >
      <Tabs
        label={t('composerReferenceCategories')}
        appearance="underline"
        toolbarEnd={
          <span className="font-mono text-micro text-muted-foreground">
            {t('composerReferenceTag')}
          </span>
        }
        items={tabs}
        value={category}
        onValueChange={selectCategory}
        onTabClick={restoreEditorFocus}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-divider px-3 py-1.5 text-micro text-muted-foreground">
        <span className="flex items-center gap-1">
          <Kbd keys={categoryKeys} /> {t('composerHintSwitchCategory')}
        </span>
        <span className="flex items-center gap-1">
          <Kbd keys={optionKeys} /> {t('composerHintSwitchItem')}
        </span>
        <span className="flex items-center gap-1">
          <Kbd>↵</Kbd> {t('composerHintInsert')}
        </span>
      </div>
    </Popover>
  );
});
