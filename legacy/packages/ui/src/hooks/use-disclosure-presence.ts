import { useLayoutEffect, useState } from 'react';

/** Mounts on first reveal and retains content for reversible close transitions. Closed callers must be inert. */
export function useDisclosurePresence(open: boolean): boolean {
  const [revealed, setRevealed] = useState(open);
  useLayoutEffect(() => {
    if (open) {
      setRevealed(true);
    }
  }, [open]);
  return open || revealed;
}
