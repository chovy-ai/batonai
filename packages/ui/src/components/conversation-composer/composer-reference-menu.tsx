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
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { Tabs } from '../tabs/tabs';
import { ComposerMenuHintBar } from './composer-menu-hint-bar';
import { ComposerReferenceOption } from './composer-reference-option';
import type { useComposerReferences } from './use-composer-references';

type ReferenceMenuProps = ReturnType<typeof useComposerReferences> & {
  editorRef: RefObject<HTMLTextAreaElement | null>;
  anchorRef: RefObject<HTMLDivElement | null>;
};
type InteractOutsideEvent = Parameters<
  NonNullable<ComponentProps<typeof Popover>['onInteractOutside']>
>[0];
const keepFocus = (event: Event) => event.preventDefault();
export const ComposerReferenceMenu = memo(function ComposerReferenceMenu({
  editorRef,
  anchorRef,
  open,
  category,
  categories,
  groups,
  hasMore,
  showMore,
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
      categories.map(({ value, label, monospace, options }) => ({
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
              className="baton-scrollbar max-h-44 overflow-y-auto overscroll-contain pt-0.5 pr-2.25 pb-0.5 pl-1.25"
            >
              {groups.map(({ label: group, entries }) => (
                <fieldset
                  key={group ?? ''}
                  aria-label={group}
                  className="min-w-0 space-y-0.5 [&+fieldset]:mt-2.5 [&+fieldset>p]:h-3 [&+fieldset>p]:translate-y-[0.5px] [&+fieldset>button>span:not([aria-hidden])]:-translate-y-px [&>button]:h-6 [&>button]:w-full [&>button]:justify-start [&>button]:gap-[5.5px] [&>button]:px-1.75"
                >
                  {group && (
                    <p className="flex h-3.5 -translate-y-[1.75px] items-center px-2 text-[10.5px] leading-none font-medium text-muted-foreground">
                      {group}
                    </p>
                  )}
                  {entries.map(({ item, index }) => {
                    const optionId = `${listId}-${index}`;
                    const selected = optionId === activeOptionId;
                    return (
                      <ComposerReferenceOption
                        key={item.value}
                        item={item}
                        selected={selected}
                        optionId={optionId}
                        monospace={
                          monospace && options.some((option) => option.value === item.value)
                        }
                        onSelect={pickOption}
                      />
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
      align="start"
      side="top"
      padding="none"
      anchorRef={anchorRef}
      open={open}
      onOpenChange={onOpenChange}
      onOpenAutoFocus={keepFocus}
      onCloseAutoFocus={keepFocus}
      onInteractOutside={keepOpenWhileEditing}
      trigger={<span aria-hidden="true" className="hidden" />}
    >
      <div className="w-(--baton-width-composer-menu) max-w-(--radix-popover-trigger-width) [&_[role=tablist]]:gap-2.75">
        <Tabs
          label={t('composerReferenceCategories')}
          appearance="underline"
          toolbarEnd={
            <span className="translate-y-[0.5px] font-mono text-interaction text-muted-foreground/75">
              {t('composerReferenceTag')}
            </span>
          }
          items={tabs}
          value={category}
          onValueChange={selectCategory}
          onTabClick={restoreEditorFocus}
        />
        {hasMore && (
          <Button size="inline" variant="ghost" onClick={showMore}>
            <span className="flex h-5 w-full -translate-y-1.75 items-center px-2.75 text-[11.5px] font-normal text-muted-foreground">
              {t('composerLoadMoreMentions')}
            </span>
          </Button>
        )}
        <ComposerMenuHintBar confirmLabel={t('composerHintInsert')} />
      </div>
    </Popover>
  );
});
