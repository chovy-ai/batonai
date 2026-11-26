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
import { BookOpen, Terminal } from '../../icons';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { Popover } from '../popover/popover';
import { Tabs } from '../tabs/tabs';
import { slashCommandCategories, type useComposerCommands } from './use-composer-commands';

type SlashMenuProps = Pick<
  ReturnType<typeof useComposerCommands>,
  | 'open'
  | 'category'
  | 'items'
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

const categoryKeys = ['Tab'] as const;
const optionKeys = ['ArrowUp', 'ArrowDown'] as const;
const hiddenTrigger = <span aria-hidden="true" className="hidden" />;

function keepFocus(event: Event) {
  event.preventDefault();
}

/**
 * Slash-command floating palette matching v18 panel 05:
 * underline category tabs, compact monospace list, and 32px keyboard hint bar.
 */
export const ComposerSlashMenu = memo(function ComposerSlashMenu({
  editorRef,
  anchorRef,
  open,
  category,
  items,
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
              className="baton-scrollbar max-h-56 overflow-y-auto overscroll-contain px-1.5"
            >
              <div className="min-w-0 space-y-0.5 [&>button]:h-7 [&>button]:w-full [&>button]:justify-start">
                {items.map((item, index) => {
                  const optionId = `${listId}-${index}`;
                  const selected = optionId === activeOptionId;
                  return (
                    <Button
                      id={optionId}
                      key={item.id}
                      role="option"
                      aria-selected={selected}
                      aria-description={item.description}
                      variant={selected ? 'selected' : 'ghost'}
                      size="sm"
                      tabIndex={-1}
                      disabled={item.disabled}
                      data-command-id={item.id}
                      onClick={pickCommand}
                    >
                      <span
                        aria-hidden="true"
                        className="flex shrink-0 text-muted-foreground [&>svg]:size-3.5"
                      >
                        {item.icon ?? (item.category === 'skill' ? <BookOpen /> : <Terminal />)}
                      </span>
                      <span className="min-w-20 shrink-0 text-start font-mono text-caption font-medium text-foreground">
                        /{item.name}
                      </span>
                      {item.description && (
                        <span className="min-w-0 flex-1 truncate text-start text-micro font-normal text-muted-foreground">
                          {item.description}
                        </span>
                      )}
                      {category === 'all' && item.category === 'skill' && (
                        <span className="shrink-0 rounded-sm bg-project-badge-1 px-1.5 py-0.5 text-micro font-medium text-project-badge-1-foreground">
                          {t('composerSlashSkillBadge')}
                        </span>
                      )}
                    </Button>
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
      side="top"
      padding="none"
      anchorRef={anchorRef}
      matchAnchorWidth
      open={open}
      onOpenChange={onOpenChange}
      onOpenAutoFocus={keepFocus}
      onCloseAutoFocus={keepFocus}
      onInteractOutside={keepOpenWhileEditing}
      trigger={hiddenTrigger}
    >
      <Tabs
        label={t('composerSlashCategories')}
        appearance="underline"
        toolbarEnd={
          <span className="font-mono text-micro text-muted-foreground">
            {t('composerSlashTag')}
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
          <Kbd>↵</Kbd> {t('composerHintRunCommand')}
        </span>
      </div>
    </Popover>
  );
});
