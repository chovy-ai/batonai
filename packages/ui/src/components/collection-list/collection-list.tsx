import { Fragment, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
import { CollectionSpacer } from './collection-spacer';
import {
  collectionGap,
  collectionHeaderHeight,
  useCollectionWindow,
} from './use-collection-window';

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
  copyId,
  loading = false,
  skeletonRows = 6,
  empty,
  batchActions,
}: CollectionListProps<Row>) {
  const t = useTranslator(uiMessages);
  const shown = useMemo(
    () =>
      columns.filter(
        (column, index) => index === 0 || !visibleColumnIds || visibleColumnIds.includes(column.id),
      ),
    [columns, visibleColumnIds],
  );
  const fixedColumns = shown.some(({ width }) => width && width !== 'grow');
  const ids = useMemo(() => rows.map(getRowId), [rows, getRowId]);
  const { enabled, virtualizer, viewportRef, trackFocus, clearFocus } = useCollectionWindow(
    ids,
    loading,
  );
  const visible = enabled
    ? virtualizer.getVirtualItems()
    : ids.map((key, index) => ({ key, index, start: 0, end: 0 }));
  const menuColumn = Boolean(getRowMenu || copyId);
  const columnSpan = shown.length + Number(Boolean(onSelectionChange)) + Number(menuColumn);
  const bottomGap = enabled
    ? collectionGap(virtualizer.getTotalSize() + collectionHeaderHeight, visible.at(-1)?.end)
    : 0;
  const selectedCount = useMemo(
    () => ids.filter((id) => selectedIds.has(id)).length,
    [ids, selectedIds],
  );
  const updateSelection = (targets: readonly string[], checked: boolean) => {
    const next = new Set(selectedIds);
    for (const id of targets) {
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
    }
    onSelectionChange?.(next);
  };
  const toggle = usePersistCallback((id: string, checked: boolean) =>
    updateSelection([id], checked),
  );
  const toggleAll = usePersistCallback((checked: boolean | 'indeterminate') =>
    updateSelection(ids, checked === true),
  );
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
        aria-rowcount={enabled ? rows.length + 1 : undefined}
        viewportRef={viewportRef}
        scroll="contained"
        layout={fixedColumns ? 'fixed' : 'auto'}
      >
        <thead className="group/header sticky top-0 z-10 h-(--baton-row-height) bg-card [&_th]:border-b [&_th]:border-border">
          <tr>
            {onSelectionChange && (
              <TableHead width="compact">
                <span
                  className="inline-flex align-middle opacity-0 group-hover/header:opacity-100 focus-within:opacity-100 data-selected:opacity-100 pointer-coarse:opacity-100"
                  data-selected={selectedCount > 0 || undefined}
                >
                  <Checkbox
                    aria-label={t('selectAll')}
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
            {menuColumn && (
              <TableHead width="compact">
                <span className="sr-only">{t('actions')}</span>
              </TableHead>
            )}
          </tr>
        </thead>
        <tbody onFocus={trackFocus} onBlur={clearFocus}>
          {loading
            ? Array.from({ length: Math.min(skeletonRows, 40) }, (_, index) => (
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
                  {menuColumn && <TableCell />}
                </TableRow>
              ))
            : visible.map(({ key, index, start }, position) => {
                const row = rows[index] as Row;
                const id = ids[index] ?? getRowId(row);
                const gap = enabled ? collectionGap(start, visible[position - 1]?.end) : 0;
                return (
                  <Fragment key={key}>
                    <CollectionSpacer height={gap} colSpan={columnSpan} />
                    <CollectionRow
                      row={row}
                      id={id}
                      label={getRowLabel(row)}
                      columns={shown}
                      selected={selectedIds.has(id)}
                      onSelect={onSelectionChange ? toggle : undefined}
                      onOpen={onOpen}
                      getMenu={getRowMenu}
                      copyId={copyId}
                      menuColumn={menuColumn}
                      virtualIndex={enabled ? index : undefined}
                      measure={enabled ? virtualizer.measureElement : undefined}
                    />
                  </Fragment>
                );
              })}
          <CollectionSpacer height={bottomGap} colSpan={columnSpan} />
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
