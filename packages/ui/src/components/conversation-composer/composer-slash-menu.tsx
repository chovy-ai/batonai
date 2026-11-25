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

const categoryKeys = ['Tab', 'ArrowLeft', 'ArrowRight'] as const;
const optionKeys = ['ArrowUp', 'ArrowDown'] as const;
const hiddenTrigger = <span aria-hidden="true" className="hidden" />;
const toolbarEnd = <span className="font-mono text-micro text-muted-foreground">/ 指令</span>;

function keepFocus(event: Event) {
  event.preventDefault();
}

/**
 * Slash-command floating palette matching v18 panel 05:
 * underline category tabs (全部 / 技能 / 内置指令), compact monospace list, and 32px keyboard hint bar.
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
              没有匹配的指令
            </p>
          ) : (
            <div
              id={listId}
              ref={listRef}
              role="listbox"
              aria-label={label}
              className="baton-scrollbar max-h-56 overflow-y-auto overscroll-contain p-1.5"
            >
              <div className="min-w-0 space-y-0.5 [&>button]:w-full [&>button]:justify-start">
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
                      <span className="shrink-0 font-mono text-label font-medium text-foreground">
                        /{item.name}
                      </span>
                      {item.description && (
                        <span className="min-w-0 flex-1 truncate text-caption font-normal text-muted-foreground">
                          {item.description}
                        </span>
                      )}
                      {category === 'all' && item.category === 'skill' && (
                        <span className="shrink-0 rounded-sm bg-chip px-1.5 py-0.5 text-micro font-normal text-muted-foreground">
                          技能
                        </span>
                      )}
                    </Button>
                  );
                })}
              </div>
            </div>
          )),
      })),
    [category, items, listId, activeOptionId],
  );

  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = open && activeOptionId && list?.ownerDocument.getElementById(activeOptionId);
    if (!list || !selected) {
      return;
    }
    const listBounds = list.getBoundingClientRect();
    const itemBounds = selected.getBoundingClientRect();
    const above = itemBounds.top - listBounds.top;
    const below = itemBounds.bottom - listBounds.bottom;
    list.scrollTop += Math.min(0, above) + Math.max(0, below);
  }, [activeOptionId, open]);

  return (
    <Popover
      label="斜杠指令"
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
        label="指令分类"
        appearance="underline"
        toolbarEnd={toolbarEnd}
        items={tabs}
        value={category}
        onValueChange={selectCategory}
        onTabClick={restoreEditorFocus}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-divider px-3 py-1.5 text-micro text-muted-foreground">
        <span className="flex items-center gap-1">
          <Kbd keys={categoryKeys} />
          切换分类
        </span>
        <span className="flex items-center gap-1">
          <Kbd keys={optionKeys} />
          切换选中
        </span>
        <span className="flex items-center gap-1">
          <Kbd>Enter</Kbd>
          执行指令
        </span>
      </div>
    </Popover>
  );
});
