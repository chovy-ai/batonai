import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../lib/component-props';

interface TableHeadProps extends WithoutStyleOverrides<ComponentProps<'th'>> {
  priority?: 'primary' | 'secondary';
}

export const TableHead = memo(function TableHead({
  scope = 'col',
  priority,
  ...props
}: TableHeadProps) {
  return (
    <th
      {...props}
      scope={scope}
      data-priority={priority}
      className="px-3 py-1 text-start text-label font-medium whitespace-nowrap text-muted-foreground @max-[30rem]:data-[priority=secondary]:hidden"
    />
  );
});
