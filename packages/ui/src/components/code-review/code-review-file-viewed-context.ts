import { createContext } from 'react';

export interface CodeReviewFileViewedContextValue {
  readonly enabled: boolean;
  readonly isViewed: (path: string) => boolean;
  readonly label: string;
  readonly onToggleViewed: (path: string, viewed: boolean, extendRange: boolean) => void;
}

/** Context updates viewed checkboxes without invalidating memoized header portals. */
export const CodeReviewFileViewedContext = createContext<CodeReviewFileViewedContextValue | null>(
  null,
);
