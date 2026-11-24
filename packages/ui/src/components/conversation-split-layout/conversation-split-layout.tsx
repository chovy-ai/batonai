import { memo, type ReactNode, useRef } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Resizable } from '../resizable/resizable';
import { ResizableHandle } from '../resizable/resizable-handle';
import { ResizablePanel } from '../resizable/resizable-panel';

interface ConversationSplitLayoutProps {
  readonly list: ReactNode;
  readonly detail: ReactNode;
  readonly showDetail: boolean;
  readonly defaultListWidth?: number;
  readonly onListWidthChange?: (width: number) => void;
}

export const ConversationSplitLayout = memo(function ConversationSplitLayout({
  list,
  detail,
  showDetail,
  defaultListWidth = 280,
  onListWidthChange,
}: ConversationSplitLayoutProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useContainerWidth(ref, 1024);
  const resize = usePersistCallback(({ inPixels }: { inPixels: number }) => {
    onListWidthChange?.(inPixels);
  });
  const listPane = (
    <div
      data-slot="conversation-split-list"
      className="flex size-full min-h-0 min-w-0 flex-col bg-sidebar [--baton-surface-panel:var(--baton-surface-sidebar)]"
    >
      {list}
    </div>
  );
  const detailPane = (
    <div data-slot="conversation-split-detail" className="flex size-full min-h-0 min-w-0 flex-col">
      {detail}
    </div>
  );
  return (
    <div ref={ref} className="flex min-h-0 min-w-0 flex-1 flex-col">
      {width < 660 ? (
        showDetail ? (
          detailPane
        ) : (
          listPane
        )
      ) : (
        <Resizable orientation="horizontal">
          <ResizablePanel
            id="conversation-list"
            defaultSize={defaultListWidth}
            minSize="220px"
            maxSize="440px"
            groupResizeBehavior="preserve-pixel-size"
            onResize={resize}
          >
            {listPane}
          </ResizablePanel>
          <ResizableHandle label="调整会话列表宽度" />
          <ResizablePanel id="conversation-detail" minSize="320px">
            {detailPane}
          </ResizablePanel>
        </Resizable>
      )}
    </div>
  );
});
