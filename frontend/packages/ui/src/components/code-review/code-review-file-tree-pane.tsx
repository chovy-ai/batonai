import { type CSSProperties, memo, type ReactNode, useMemo } from 'react';
import { RIGHT_PANEL_WIDTH_VAR, usePanelInlineSize } from '../../hooks/use-panel-inline-size';
import { cn } from '../../lib/cn';
import { RightPanelResizeHandle } from '../workspace-layout/right-panel-resize-handle';

const DEFAULT_TREE_WIDTH = 320;
const MIN_TREE_WIDTH = 192;
const MAX_TREE_WIDTH = 560;
const SIBLING_MIN_WIDTH = 256;
const MAX_VIEWPORT_FRACTION = 0.4;

export interface CodeReviewFileTreePaneProps {
  readonly width?: number;
  readonly resizeLabel: string;
  readonly onWidthChange?: (width: number) => void;
  readonly className?: string;
  readonly children: ReactNode;
}

export const CodeReviewFileTreePane = memo(function CodeReviewFileTreePane({
  width = DEFAULT_TREE_WIDTH,
  resizeLabel,
  onWidthChange,
  className,
  children,
}: CodeReviewFileTreePaneProps) {
  const resize = usePanelInlineSize({
    width,
    minWidth: MIN_TREE_WIDTH,
    maxWidth: MAX_TREE_WIDTH,
    siblingMinWidth: SIBLING_MIN_WIDTH,
    maxViewportFraction: MAX_VIEWPORT_FRACTION,
    enabled: Boolean(onWidthChange),
    onWidthCommit: (nextWidth) => onWidthChange?.(nextWidth),
  });

  const style = useMemo<CSSProperties>(
    () => ({
      [RIGHT_PANEL_WIDTH_VAR as string]: `${resize.width}px`,
      width: `var(${RIGHT_PANEL_WIDTH_VAR})`,
    }),
    [resize.width],
  );

  return (
    <aside
      ref={resize.observeRow}
      style={style}
      className={cn(
        'relative flex h-full min-h-0 shrink-0 flex-col border-l border-border/60 bg-background',
        className,
      )}
    >
      {onWidthChange ? (
        <RightPanelResizeHandle
          handlers={resize.handlers}
          label={resizeLabel}
          valueNow={resize.width}
          valueMin={resize.minWidth}
          valueMax={resize.maxWidth}
          onStepWidth={onWidthChange}
        />
      ) : null}
      {children}
    </aside>
  );
});
