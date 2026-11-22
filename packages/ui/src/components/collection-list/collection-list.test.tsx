import { expect, it, vi } from 'vitest';
import { clickButton, renderUi } from '../../test-support/render-ui';
import { CollectionList } from './collection-list';
import type { CollectionColumn } from './collection-list-types';

const rows = [{ id: 'one', name: '审查代码' }];
const columns: readonly CollectionColumn<(typeof rows)[number]>[] = [
  { id: 'name', label: '智能体', sortable: true, render: (row) => row.name },
  { id: 'id', label: 'ID', render: (row) => row.id },
];
const getRowId = (row: (typeof rows)[number]) => row.id;
const getRowLabel = (row: (typeof rows)[number]) => row.name;

it('keeps the first column and requests sort and selection changes', async () => {
  const onSortChange = vi.fn();
  const onSelectionChange = vi.fn();
  const { container } = await renderUi(
    <CollectionList
      label="智能体"
      columns={columns}
      visibleColumnIds={[]}
      rows={rows}
      getRowId={getRowId}
      getRowLabel={getRowLabel}
      onSortChange={onSortChange}
      onSelectionChange={onSelectionChange}
    />,
  );
  expect(container.textContent).not.toContain('ID');
  await clickButton('智能体');
  expect(onSortChange).toHaveBeenCalledExactlyOnceWith({
    columnId: 'name',
    direction: 'ascending',
  });
  await clickButton('选择 审查代码');
  expect(onSelectionChange).toHaveBeenCalledExactlyOnceWith(new Set(['one']));
});
