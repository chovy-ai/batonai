import { type ComponentProps, memo } from 'react';
import { Inbox, Search } from '../../icons';
import { Empty } from '../empty/empty';

interface EmptyStateProps
  extends Pick<ComponentProps<typeof Empty>, 'title' | 'description' | 'action'> {
  kind?: 'initial' | 'no-results';
}

export const EmptyState = memo(function EmptyState({
  kind = 'initial',
  ...props
}: EmptyStateProps) {
  const filtered = kind === 'no-results';

  return (
    <Empty
      {...props}
      density={filtered ? 'compact' : 'default'}
      icon={filtered ? <Search /> : <Inbox />}
    />
  );
});
