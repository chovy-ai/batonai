import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronRight } from '../../icons';
import { Button } from '../button/button';

export interface CodeReviewHeaderPrefixProps {
  readonly fileKey: string;
  readonly collapsed: boolean;
  readonly expandLabel: string;
  readonly collapseLabel: string;
  readonly onToggle: (fileKey: string) => void;
}

export const CodeReviewHeaderPrefix = memo(function CodeReviewHeaderPrefix({
  fileKey,
  collapsed,
  expandLabel,
  collapseLabel,
  onToggle,
}: CodeReviewHeaderPrefixProps) {
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onToggle(fileKey);
  });

  return (
    <Button
      type="button"
      size="icon-micro"
      variant="ghost-muted"
      data-diff-file-key={fileKey}
      aria-expanded={!collapsed}
      aria-label={collapsed ? expandLabel : collapseLabel}
      className="mr-1"
      onClick={handleClick}
    >
      {collapsed ? (
        <ChevronRight aria-hidden className="size-4" />
      ) : (
        <ChevronDown aria-hidden className="size-4" />
      )}
    </Button>
  );
});
