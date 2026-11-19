import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

type TableProps = WithoutStyleOverrides<ComponentProps<'table'>>;

export const Table = memo(function Table(props: TableProps) {
  return (
    <div className="baton-scrollbar @container relative w-full overflow-x-auto overscroll-x-contain">
      <table {...props} data-slot="table" className="w-full border-collapse text-left text-body" />
    </div>
  );
});
