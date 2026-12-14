import { memo, type ReactNode } from 'react';

export interface CodeReviewAnnotationContainerProps {
  readonly children: ReactNode;
}

/** Folded resolved conversations alone add no vertical padding, so the code reads straight through. */
export const CodeReviewAnnotationContainer = memo(function CodeReviewAnnotationContainer({
  children,
}: CodeReviewAnnotationContainerProps) {
  return (
    <div className="relative font-sans text-foreground has-[>:not([data-resolved-threads])]:py-1">
      {children}
    </div>
  );
});
