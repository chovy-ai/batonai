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
import { ComposerSlashMenuItem } from './composer-slash-menu-item';
import { slashCommandCategories, type useComposerCommands } from './use-composer-commands';

type SlashMenuProps = Pick<
  ReturnType<typeof useComposerCommands>,
  | 'open'
  | 'category'
  | 'items'
  | 'hasMore'
  | 'showMore'
  | 'listId'
  | 'activeOptionId'
  | 'onOpenChange'
  | 'selectCategory'
  | 'selectCommand'
> & {
  editorRef: RefObject<HTMLTextAreaElement | null>;
  anchorRef: RefObject<HTMLDivElement | null>;
};

type InteractOutsideEvent = Parameters<
  NonNullable<ComponentProps<typeof Popover>['onInteractOutside']>
>[0];

const hiddenTrigger = <span aria-hidden="true" className="hidden" />;

const keepFocus = (event: Event) => event.preventDefault();

export const ComposerSlashMenu = memo(function ComposerSlashMenu({
  editorRef,
  anchorRef,
  open,
  category,
  items,
  hasMore,
  showMore,
  listId,
  activeOptionId,
  onOpenChange,
  selectCategory,
  selectCommand,
}: SlashMenuProps) {
  const t = useTranslator(uiMessages);
  const listRef = useRef<HTMLDivElement>(null);
  const restoreEditorFocus = usePersistCallback(() => {
    editorRef.current?.focus({ preventScroll: true });
  });
  const keepOpenWhileEditing = usePersistCallback((event: InteractOutsideEvent) => {
    if (event.target === editorRef.current) {
      event.preventDefault();
    }
  });
  const pickCommand = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.commandId;
    if (id !== undefined) {
      selectCommand(id);
    }
  });

  const tabs = useMemo(
    () =>
      slashCommandCategories.map(({ value, label }) => ({
        value,
        label,
        content:
          value === category &&
          (items.length === 0 ? (
            <p role="status" className="px-2 py-3 text-center text-label text-muted-foreground">
              {t('composerSlashNoMatches')}
            </p>
          ) : (
            <div
              id={listId}
              ref={listRef}
              role="listbox"
              aria-label={label}
              className="baton-scrollbar max-h-56 overflow-y-auto overscroll-contain pt-0.25 pr-2.25 pb-1 pl-1.25"
            >
              <div className="min-w-0 space-y-0.5 [&>button]:h-[25px] [&>button]:w-full [&>button]:justify-start [&>button]:gap-[5.5px] [&>button]:pl-1.75 [&>button]:pr-2.25">
                {items.map((item, index) => {
                  const optionId = `${listId}-${index}`;
                  return (
                    <ComposerSlashMenuItem
                      key={item.id}
                      item={item}
                      optionId={optionId}
                      selected={optionId === activeOptionId}
                      showSkillBadge={category === 'all' && item.category === 'skill'}
                      skillBadgeLabel={t('composerSlashSkillBadge')}
                      onSelect={pickCommand}
                    />
                  );
                })}
              </div>
            </div>
          )),
      })),
    [category, items, listId, activeOptionId, t],
  );

  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = open && activeOptionId && list?.ownerDocument.getElementById(activeOptionId);
    if (!list || !selected) {
      return;
    }
    const listBounds = list.getBoundingClientRect();
    const itemBounds = selected.getBoundingClientRect();
    list.scrollTop +=
      Math.min(0, itemBounds.top - listBounds.top) +
      Math.max(0, itemBounds.bottom - listBounds.bottom);
  }, [activeOptionId, open]);

  return (
    <Popover
      label={t('composerSlashLabel')}
      align="start"
      side="top"
      padding="none"
      anchorRef={anchorRef}
      open={open}
      onOpenChange={onOpenChange}
      onOpenAutoFocus={keepFocus}
      onCloseAutoFocus={keepFocus}
      onInteractOutside={keepOpenWhileEditing}
      trigger={hiddenTrigger}
    >
      <div className="w-(--baton-width-composer-menu) max-w-(--radix-popover-trigger-width) [&_[role=tablist]]:gap-4">
        <Tabs
          label={t('composerSlashCategories')}
          appearance="underline"
          toolbarEnd={
            <span className="translate-y-[0.5px] font-mono text-interaction text-muted-foreground/75">
              {t('composerSlashTag')}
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
              {t('composerLoadMoreCommands')}
            </span>
          </Button>
        )}
        <ComposerMenuHintBar confirmLabel={t('composerHintRunCommand')} />
      </div>
    </Popover>
  );
});
