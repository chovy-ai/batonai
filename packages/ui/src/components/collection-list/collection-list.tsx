import { memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Checkbox } from '../checkbox/checkbox';
import { SelectionBar } from '../selection-bar/selection-bar';
import { Skeleton } from '../skeleton/skeleton';
import { Table } from '../table/table';
import { TableCell } from '../table/table-cell';
import { TableHead } from '../table/table-head';
import { TableRow } from '../table/table-row';
import { CollectionHeaderCell } from './collection-header-cell';
import type { CollectionListProps } from './collection-list-types';
import { CollectionRow } from './collection-row';

const noSelection = new Set<string>();

const MemoizedCollectionList = memo(function CollectionList<Row>({
  label,
  rows,
  getRowId,
  getRowLabel,
  columns,
  visibleColumnIds,
  sort,
  onSortChange,
  selectedIds = noSelection,
  onSelectionChange,
  onOpen,
  getRowMenu,
  loading = false,
  skeletonRows = 6,
  empty,
  batchActions,
}: CollectionListProps<Row>) {
  const shown = useMemo(
    () =>
      columns.filter(
        (column, index) => index === 0 || !visibleColumnIds || visibleColumnIds.includes(column.id),
      ),
    [columns, visibleColumnIds],
  );
  const fixedColumns = shown.some(({ width }) => width && width !== 'grow');
  const ids = useMemo(() => rows.map(getRowId), [rows, getRowId]);
  const selectedCount = ids.filter((id) => selectedIds.has(id)).length;
  const toggle = usePersistCallback((id: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    onSelectionChange?.(next);
  });
  const toggleAll = usePersistCallback((checked: boolean | 'indeterminate') => {
    const next = new Set(selectedIds);
    for (const id of ids) {
      if (checked === true) {
        next.add(id);
      } else {
        next.delete(id);
      }
    }
    onSelectionChange?.(next);
  });
  const clear = usePersistCallback(() => onSelectionChange?.(new Set()));

  return (
    <div
      data-slot="collection-list"
      data-sticky-table
      data-fixed-columns={fixedColumns || undefined}
      className="group relative flex h-full min-h-0 flex-col"
    >
      <Table
        aria-label={label}
        aria-busy={loading || undefined}
        scroll="contained"
        layout={fixedColumns ? 'fixed' : 'auto'}
      >
        <thead className="group/header sticky top-0 z-10 h-(--baton-row-height) bg-card">
          <tr>
            {onSelectionChange && (
              <TableHead width="compact">
                <span
                  className="inline-flex align-middle opacity-0 group-hover/header:opacity-100 focus-within:opacity-100 data-selected:opacity-100 pointer-coarse:opacity-100"
                  data-selected={selectedCount > 0 || undefined}
                >
                  <Checkbox
                    aria-label="选择全部"
                    disabled={loading || rows.length === 0}
                    checked={
                      selectedCount > 0 && (selectedCount === rows.length || 'indeterminate')
                    }
                    onCheckedChange={toggleAll}
                  />
                </span>
              </TableHead>
            )}
            {shown.map((column, index) => (
              <CollectionHeaderCell
                key={column.id}
                id={column.id}
                label={column.label}
                priority={index === 0 ? 'primary' : column.priority}
                width={column.width ?? (index === 0 ? 'grow' : 'compact')}
                sort={sort}
                onSortChange={column.sortable ? onSortChange : undefined}
              />
            ))}
            {getRowMenu && (
              <TableHead width="compact">
                <span className="sr-only">操作</span>
              </TableHead>
            )}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: skeletonRows }, (_, index) => (
                <TableRow aria-hidden="true" key={index} separator={false}>
                  {onSelectionChange && <TableCell />}
                  {shown.map((column, columnIndex) => (
                    <TableCell
                      key={column.id}
                      priority={columnIndex === 0 ? 'primary' : column.priority}
                    >
                      <div className={columnIndex === 0 ? 'w-32' : 'w-14'}>
                        <Skeleton />
                      </div>
                    </TableCell>
                  ))}
                  {getRowMenu && <TableCell />}
                </TableRow>
              ))
            : rows.map((row, index) => {
                const id = ids[index] ?? getRowId(row);
                return (
                  <CollectionRow
                    key={id}
                    row={row}
                    id={id}
                    label={getRowLabel(row)}
                    columns={shown}
                    selected={selectedIds.has(id)}
                    onSelect={onSelectionChange ? toggle : undefined}
                    onOpen={onOpen}
                    menu={getRowMenu?.(row)}
                    menuColumn={Boolean(getRowMenu)}
                  />
                );
              })}
        </tbody>
        {!loading && rows.length === 0 && empty && (
          <caption className="caption-bottom">{empty}</caption>
        )}
      </Table>
      {onSelectionChange && !loading && (
        <SelectionBar
          count={selectedIds.size}
          onClear={clear}
          actions={batchActions}
          position="overlay"
        />
      )}
    </div>
  );
}) as <Row>(props: CollectionListProps<Row>) => ReturnType<typeof Table>;

export { MemoizedCollectionList as CollectionList };
