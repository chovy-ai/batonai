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
import { Popover } from '../popover/popover';
import { Tabs } from '../tabs/tabs';
import type { ComposerEditorHandle } from './composer-editor-types';
import { ComposerMenuHintBar } from './composer-menu-hint-bar';
import { ComposerReferenceOption } from './composer-reference-option';
import type { useComposerReferences } from './use-composer-references';

type ReferenceMenuProps = ReturnType<typeof useComposerReferences> & {
  editorRef: RefObject<ComposerEditorHandle | null>;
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
    if (event.target instanceof Node && editorRef.current?.element?.contains(event.target)) {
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
              className="baton-scrollbar max-h-44 overflow-y-auto overscroll-contain pt-0 pr-2.5 pb-0 pl-1.5"
            >
              {groups.map(({ label: group, entries }) => (
                <fieldset
                  key={group ?? ''}
                  aria-label={group}
                  className="min-w-0 space-y-0.5 [&>p]:mb-0 [&+fieldset]:mt-2.5 [&+fieldset>p]:h-4.5 [&:first-child>p]:translate-y-px [&+fieldset>p]:-translate-y-[1.5px] [&+fieldset>button>span:not([aria-hidden])]:-translate-y-0.5 [&+fieldset>button>span[aria-hidden]]:-translate-y-0.75 [&>button]:h-7 [&>button]:w-full [&>button]:justify-start [&>button]:gap-1.75 [&>button]:px-2"
                >
                  {group && (
                    <p className="flex h-6.5 items-center px-2 text-stream-timestamp leading-none font-medium text-muted-foreground">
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
      trigger={
        <Button size="icon-sm" variant="subtle" aria-label={t('composerInsertReference')}>
          <AtSign size={16} className="size-4" />
        </Button>
      }
    >
      <div
        data-slot="composer-reference-panel"
        className="baton-conversation-chrome [&_[data-slot=tabs-header]]:h-9.5 [&_[data-slot=tabs-header]]:px-3.5 [&_[role=tab]]:h-9.5 [&_[role=tab]]:text-label [&_[role=tabpanel]]:py-0 w-(--baton-width-composer-menu) max-w-(--radix-popover-content-available-width) [&_[role=tablist]]:gap-3.5"
      >
        <Tabs
          label={t('composerReferenceCategories')}
          appearance="underline"
          toolbarEnd={
            <span className="translate-y-[0.5px] font-mono text-stream-timestamp text-muted-foreground/75">
              {t('composerReferenceTag')}
            </span>
          }
          items={tabs}
          value={category}
          onValueChange={selectCategory}
          onTabClick={restoreEditorFocus}
        />
        {hasMore && (
          <div className="[&>button]:h-8.5 [&>button]:p-0">
            <Button size="inline" variant="ghost" onClick={showMore}>
              <span className="flex h-8.5 w-full -translate-y-1 items-center px-3.5 text-stream-action font-normal text-muted-foreground">
                {t('composerLoadMoreMentions')}
              </span>
            </Button>
          </div>
        )}
        <ComposerMenuHintBar confirmLabel={t('composerHintInsert')} />
      </div>
    </Popover>
  );
});
