import { useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';

export function useCollapsibleState(
  controlled: boolean | undefined,
  initial: boolean,
  onChange: ((open: boolean) => void) | undefined,
) {
  const [expanded, setExpanded] = useState(initial);
  const change = usePersistCallback((value: boolean) => {
    setExpanded(value);
    onChange?.(value);
  });
  return [controlled ?? expanded, change] as const;
}
