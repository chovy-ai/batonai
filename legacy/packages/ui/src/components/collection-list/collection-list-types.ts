import type { ReactNode } from 'react';
import type { MenuEntry } from '../menu-items/menu-items';

export interface CollectionColumn<Row> {
  id: string;
  label: string;
  render: (row: Row) => ReactNode;
  sortable?: boolean;
  /** Optional column width for wide containers. The default lets the first column fill the table. */
  width?: 'grow' | 'lg' | 'xl' | '2xl';
  priority?: 'primary' | 'secondary';
}

export interface CollectionSort {
  columnId: string;
  direction: 'ascending' | 'descending';
}

export interface CollectionCopyId {
  label: string;
  copiedLabel: string;
  errorLabel: string;
}

export interface CollectionListProps<Row> {
  label: string;
  rows: readonly Row[];
  getRowId: (row: Row) => string;
  getRowLabel: (row: Row) => string;
  columns: readonly CollectionColumn<Row>[];
  visibleColumnIds?: readonly string[];
  /** Rows are supplied in display order. Header actions request a new sort from the caller. */
  sort?: CollectionSort;
  onSortChange?: (sort: CollectionSort) => void;
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (ids: ReadonlySet<string>) => void;
  /** When provided, the first visible cell is the row's named opening control. */
  onOpen?: (row: Row) => void;
  /** Builds the menu entries during render. Menu actions run on selection. */
  getRowMenu?: (row: Row) => readonly MenuEntry[];
  /** Adds a copy action to both row menus, with feedback on the menu trigger. */
  copyId?: CollectionCopyId;
  loading?: boolean;
  skeletonRows?: number;
  empty?: ReactNode;
  batchActions?: ReactNode;
}
