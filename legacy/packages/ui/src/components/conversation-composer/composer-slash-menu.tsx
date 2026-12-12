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
import type { ComposerEditorHandle } from './composer-editor-types';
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
  editorRef: RefObject<ComposerEditorHandle | null>;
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
    if (event.target instanceof Node && editorRef.current?.element?.contains(event.target)) {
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
              className="baton-scrollbar max-h-56 overflow-y-auto overscroll-contain pt-1.5 pr-2.5 pb-0 pl-1.5"
            >
              <div className="min-w-0 space-y-0.75 [&>button]:h-7.25 [&>button]:w-full [&>button]:justify-start [&>button]:gap-1.75 [&>button]:pl-2 [&>button]:pr-2">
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
      <div
        data-slot="composer-slash-panel"
        className="baton-conversation-chrome [&_[data-slot=tabs-header]]:h-9.5 [&_[data-slot=tabs-header]]:px-3.5 [&_[role=tab]]:h-9.5 [&_[role=tab]]:text-label [&_[role=tabpanel]]:py-0 w-(--baton-width-slash-menu) max-w-(--radix-popover-content-available-width) [&_[role=tablist]]:gap-4 [&_[role=tablist]>div:first-child]:min-w-5.5 [&_[role=tablist]>div:nth-child(2)]:min-w-9"
      >
        <Tabs
          label={t('composerSlashCategories')}
          appearance="underline"
          toolbarEnd={
            <span className="translate-y-[0.5px] font-mono text-stream-timestamp text-muted-foreground/75">
              {t('composerSlashTag')}
            </span>
          }
          items={tabs}
          value={category}
          onValueChange={selectCategory}
          onTabClick={restoreEditorFocus}
        />
        {hasMore && (
          <div className="[&>button]:h-8.75 [&>button]:p-0">
            <Button size="inline" variant="ghost" onClick={showMore}>
              <span className="flex h-8.75 w-full items-center px-3.5 text-stream-action font-normal text-muted-foreground">
                {t('composerLoadMoreCommands')}
              </span>
            </Button>
          </div>
        )}
        <ComposerMenuHintBar confirmLabel={t('composerHintRunCommand')} />
      </div>
    </Popover>
  );
});
