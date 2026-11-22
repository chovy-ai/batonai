import { type ComponentProps, memo } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown } from '../../icons';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

export type TableSortDirection = 'ascending' | 'descending' | 'none';

interface TableHeadProps extends Omit<WithoutStyleOverrides<ComponentProps<'th'>>, 'aria-sort'> {
  priority?: 'primary' | 'secondary';
  width?: 'grow' | 'compact' | 'lg' | 'xl' | '2xl';
  /** Current sort direction for this column; renders aria-sort and a sort icon. */
  sort?: TableSortDirection;
  /** Makes the header interactive to cycle or toggle column sorting. */
  onSort?: () => void;
  /** Optional accessible name for the sort button; defaults to the header label. */
  sortLabel?: string;
}

function renderSortIcon(direction: TableSortDirection) {
  switch (direction) {
    case 'ascending':
      return <ArrowUp size={13} aria-hidden="true" className="shrink-0 text-foreground" />;
    case 'descending':
      return <ArrowDown size={13} aria-hidden="true" className="shrink-0 text-foreground" />;
    case 'none':
      return (
        <ChevronsUpDown
          size={13}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground opacity-60 motion-safe:transition-opacity group-hover/sort:opacity-100 group-focus-visible/sort:opacity-100"
        />
      );
  }
}

export const TableHead = memo(function TableHead({
  scope = 'col',
  priority,
  width,
  sort,
  onSort,
  sortLabel,
  children,
  ...props
}: TableHeadProps) {
  const isActiveSort = sort === 'ascending' || sort === 'descending';
  const sortState = onSort ? (sort ?? 'none') : isActiveSort ? sort : undefined;

  return (
    <th
      {...props}
      scope={scope}
      aria-sort={sortState}
      data-priority={priority}
      className={cn(
        'px-3 py-1 text-start text-label font-medium whitespace-nowrap text-muted-foreground group-data-sticky-table:text-caption group-data-sticky-table:font-normal @max-[30rem]:data-[priority=secondary]:hidden',
        width === 'grow' && 'w-full @xl:group-data-fixed-columns:w-auto',
        width === 'compact' && 'w-px @xl:group-data-fixed-columns:w-10',
        width === 'lg' && '@xl:w-36',
        width === 'xl' && '@xl:w-41',
        width === '2xl' && '@xl:w-60',
      )}
    >
      {onSort && sortState ? (
        <button
          type="button"
          onClick={onSort}
          aria-label={sortLabel}
          data-sorted={isActiveSort || undefined}
          className="group/sort -mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-start font-medium text-inherit motion-safe:transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring data-sorted:text-foreground"
        >
          <span>{children}</span>
          {renderSortIcon(sortState)}
        </button>
      ) : sortState ? (
        <span className={cn('inline-flex items-center gap-1', isActiveSort && 'text-foreground')}>
          <span>{children}</span>
          {renderSortIcon(sortState)}
        </span>
      ) : (
        children
      )}
    </th>
  );
});
