import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { TableHead } from '../table/table-head';
import type { CollectionSort } from './collection-list-types';

interface CollectionHeaderCellProps {
  id: string;
  label: string;
  priority?: 'primary' | 'secondary';
  grow?: boolean;
  sort?: CollectionSort;
  onSortChange?: (sort: CollectionSort) => void;
}

export const CollectionHeaderCell = memo(function CollectionHeaderCell({
  id,
  label,
  priority,
  grow,
  sort,
  onSortChange,
}: CollectionHeaderCellProps) {
  const direction = sort?.columnId === id ? sort.direction : undefined;
  const change = usePersistCallback(() => {
    onSortChange?.({
      columnId: id,
      direction: direction === 'ascending' ? 'descending' : 'ascending',
    });
  });
  return (
    <TableHead
      priority={priority}
      width={grow ? 'grow' : 'compact'}
      sort={direction}
      onSort={onSortChange ? change : undefined}
    >
      {label}
    </TableHead>
  );
});
