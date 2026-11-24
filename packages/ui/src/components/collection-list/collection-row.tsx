import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Ellipsis } from '../../icons';
import { Button } from '../button/button';
import { Checkbox } from '../checkbox/checkbox';
import { ContextMenu } from '../context-menu/context-menu';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu';
import type { MenuEntry } from '../menu-items/menu-items';
import { TableCell } from '../table/table-cell';
import { TableRow } from '../table/table-row';
import { TableRowActions } from '../table/table-row-actions';
import type { CollectionColumn } from './collection-list-types';

interface CollectionRowProps<Row> {
  row: Row;
  id: string;
  label: string;
  columns: readonly CollectionColumn<Row>[];
  selected: boolean;
  onSelect?: (id: string, checked: boolean) => void;
  onOpen?: (row: Row) => void;
  menu?: readonly MenuEntry[];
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
  menu,
  menuColumn,
  virtualIndex,
  measure,
}: CollectionRowProps<Row>) {
  const toggle = usePersistCallback((checked: boolean | 'indeterminate') =>
    onSelect?.(id, checked === true),
  );
  const open = usePersistCallback(() => onOpen?.(row));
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
            <Checkbox checked={selected} aria-label={`选择 ${label}`} onCheckedChange={toggle} />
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
            <TableRowActions>
              <DropdownMenu
                align="end"
                items={menu}
                trigger={
                  <Button variant="ghost" size="icon-xs" aria-label={`${label}的操作`}>
                    <Ellipsis aria-hidden="true" />
                  </Button>
                }
              />
            </TableRowActions>
          ) : null}
        </TableCell>
      )}
    </TableRow>
  );
  return menu?.length ? <ContextMenu items={menu}>{items}</ContextMenu> : items;
}) as <Row>(props: CollectionRowProps<Row>) => ReturnType<typeof TableRow>;

export { MemoizedCollectionRow as CollectionRow };
