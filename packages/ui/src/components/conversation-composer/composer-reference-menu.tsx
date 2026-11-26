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
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { Tabs } from '../tabs/tabs';
import { ComposerMenuHintBar } from './composer-menu-hint-bar';
import type { useComposerReferences } from './use-composer-references';

type ReferenceMenuProps = ReturnType<typeof useComposerReferences> & {
  disabled: boolean;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  anchorRef: RefObject<HTMLDivElement | null>;
};

type InteractOutsideEvent = Parameters<
  NonNullable<ComponentProps<typeof Popover>['onInteractOutside']>
>[0];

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
              className="baton-scrollbar max-h-44 overflow-y-auto overscroll-contain px-1.25 py-0.5"
            >
              {groups.map(({ label: group, entries }) => (
                <fieldset
                  key={group ?? ''}
                  aria-label={group}
                  className="min-w-0 space-y-0.5 [&>button]:h-6 [&>button]:w-full [&>button]:justify-start [&>button]:gap-1.5 [&>button]:px-2"
                >
                  {group && (
                    <p className="px-2 pt-1 pb-0.5 text-[10.5px] leading-tight font-medium text-muted-foreground">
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
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex shrink-0 [&>svg]:size-3.5',
                              selected ? 'text-foreground' : 'text-muted-foreground',
                            )}
                          >
                            {item.icon}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-start text-caption">
                          {item.label}
                        </span>
                        {item.description && (
                          <span className="max-w-44 shrink-0 truncate font-mono text-[10.5px] text-muted-foreground/75">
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
      <div className="w-(--baton-width-composer-menu) max-w-(--radix-popover-trigger-width)">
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
        <ComposerMenuHintBar confirmLabel={t('composerHintInsert')} />
      </div>
    </Popover>
  );
});
