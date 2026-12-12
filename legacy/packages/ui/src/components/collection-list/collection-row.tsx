import { memo, useMemo } from 'react';
import { useCopyFeedback } from '../../hooks/use-copy-feedback';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Button } from '../button/button';
import { Checkbox } from '../checkbox/checkbox';
import { ContextMenu } from '../context-menu/context-menu';
import { CopyFeedbackIcon } from '../copy-button/copy-feedback-icon';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu';
import type { MenuEntry } from '../menu-items/menu-items';
import { TableCell } from '../table/table-cell';
import { TableRow } from '../table/table-row';
import { TableRowActions } from '../table/table-row-actions';
import type { CollectionColumn, CollectionCopyId } from './collection-list-types';

interface CollectionRowProps<Row> {
  row: Row;
  id: string;
  label: string;
  columns: readonly CollectionColumn<Row>[];
  selected: boolean;
  onSelect?: (id: string, checked: boolean) => void;
  onOpen?: (row: Row) => void;
  getMenu?: (row: Row) => readonly MenuEntry[];
  copyId?: CollectionCopyId;
  menuColumn: boolean;
  virtualIndex?: number;
  measure?: (node: HTMLTableRowElement | null) => void;
}

const MemoizedCollectionRow = memo(function CollectionRow<Row>({
  row,
  id,
  label,
  columns,
  selected,
  onSelect,
  onOpen,
  getMenu,
  copyId,
  menuColumn,
  virtualIndex,
  measure,
}: CollectionRowProps<Row>) {
  const t = useTranslator(uiMessages);
  const toggle = usePersistCallback((checked: boolean | 'indeterminate') =>
    onSelect?.(id, checked === true),
  );
  const open = usePersistCallback(() => onOpen?.(row));
  const { copy, status, announcement } = useCopyFeedback(id, copyId);
  const menu = useMemo(() => {
    const entries = getMenu?.(row);
    return copyId
      ? [
          ...(entries ?? []),
          {
            id: 'copy-row-id',
            label: copyId.label,
            icon: <CopyFeedbackIcon status="idle" />,
            onSelect: copy,
          },
        ]
      : entries;
  }, [row, getMenu, copyId, copy]);
  const items = (
    <TableRow
      selected={selected}
      separator={false}
      ref={measure}
      data-index={virtualIndex}
      aria-rowindex={virtualIndex === undefined ? undefined : virtualIndex + 2}
    >
      {onSelect && (
        <TableCell>
          <TableRowActions align="start" visible={selected}>
            <Checkbox
              checked={selected}
              aria-label={t('selectItem', { label })}
              onCheckedChange={toggle}
            />
          </TableRowActions>
        </TableCell>
      )}
      {columns.map((column, index) => (
        <TableCell
          singleLine
          width={index === 0 ? 'grow' : undefined}
          key={column.id}
          priority={index === 0 ? 'primary' : column.priority}
        >
          {index === 0 && onOpen ? (
            <button
              type="button"
              onClick={open}
              className="block w-full min-w-0 truncate rounded-sm text-left font-medium focus-visible:outline-2 focus-visible:outline-ring"
            >
              {column.render(row)}
            </button>
          ) : index === 0 ? (
            <div className="min-w-0 truncate">{column.render(row)}</div>
          ) : (
            column.render(row)
          )}
        </TableCell>
      ))}
      {menuColumn && (
        <TableCell>
          {menu?.length ? (
            <TableRowActions visible={status !== 'idle'}>
              <DropdownMenu
                align="end"
                items={menu}
                trigger={
                  <Button variant="ghost" size="icon-xs" aria-label={t('itemActions', { label })}>
                    <CopyFeedbackIcon status={status} idle="menu" />
                  </Button>
                }
              />
              {copyId && (
                <span className="sr-only" role="status">
                  {announcement}
                </span>
              )}
            </TableRowActions>
          ) : null}
        </TableCell>
      )}
    </TableRow>
  );
  return menu?.length ? <ContextMenu items={menu}>{items}</ContextMenu> : items;
}) as <Row>(props: CollectionRowProps<Row>) => ReturnType<typeof TableRow>;

export { MemoizedCollectionRow as CollectionRow };
