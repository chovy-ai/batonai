import { usePersistCallback } from '@batonai/ui';
import { createContext, useContext, useState } from 'react';

export type PreviewDisclosures = Map<string, Set<string>>;

interface PreviewDisclosureScope {
  turnId: string;
  disclosures: PreviewDisclosures;
}

export const PreviewDisclosureContext = createContext<PreviewDisclosureScope | null>(null);

export function usePreviewDisclosure(
  key: string,
  onChange: (open: boolean) => void,
  ownScope?: PreviewDisclosureScope,
) {
  const inherited = useContext(PreviewDisclosureContext);
  const scope = ownScope ?? inherited;
  const [open, setOpen] = useState(() => scope?.disclosures.get(scope.turnId)?.has(key) ?? false);
  const change = usePersistCallback((next: boolean) => {
    if (scope) {
      const { disclosures, turnId } = scope;
      const sections = disclosures.get(turnId);
      if (next) {
        const openSections = sections ?? new Set<string>();
        openSections.add(key);
        disclosures.set(turnId, openSections);
      } else if (sections?.delete(key) && sections.size === 0) {
        disclosures.delete(turnId);
      }
    }
    onChange(next);
    setOpen(next);
  });
  return [open, change] as const;
}
