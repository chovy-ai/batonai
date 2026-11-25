import { createContext, memo, type ReactNode, useContext, useMemo, useRef } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Resizable } from '../resizable/resizable';
import { ResizableHandle } from '../resizable/resizable-handle';
import { ResizablePanel } from '../resizable/resizable-panel';

export interface ConversationSplitContextValue {
  /** True when the split layout collapses to a single pane and shows one view at a time. */
  readonly isSinglePane: boolean;
}

const ConversationSplitContext = createContext<ConversationSplitContextValue | null>(null);

export function useConversationSplitContext(): ConversationSplitContextValue | null {
  return useContext(ConversationSplitContext);
}

interface ConversationSplitLayoutProps {
  readonly list: ReactNode;
  readonly detail: ReactNode;
  readonly showDetail: boolean;
  /** Whether the secondary conversation list pane is expanded on wide viewports. Default true. */
  readonly listOpen?: boolean;
  readonly defaultListWidth?: number;
  readonly onListWidthChange?: (width: number) => void;
}

export const ConversationSplitLayout = memo(function ConversationSplitLayout({
  list,
  detail,
  showDetail,
  listOpen = true,
  defaultListWidth = 288,
  onListWidthChange,
}: ConversationSplitLayoutProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useContainerWidth(ref, 1024);
  const isSinglePane = width < 660;
  const resize = usePersistCallback(({ inPixels }: { inPixels: number }) => {
    onListWidthChange?.(inPixels);
  });
  const contextValue = useMemo<ConversationSplitContextValue>(
    () => ({ isSinglePane }),
    [isSinglePane],
  );
  const listPane = (
    <div
      data-slot="conversation-split-list"
      className="flex size-full min-h-0 min-w-0 flex-col bg-sidebar"
    >
      {list}
    </div>
  );
  const detailPane = (
    <div
      data-slot="conversation-split-detail"
      className="flex size-full min-h-0 min-w-0 flex-col bg-card"
    >
      {detail}
    </div>
  );
  return (
    <ConversationSplitContext.Provider value={contextValue}>
      <div
        ref={ref}
        data-slot="conversation-split-layout"
        data-split={isSinglePane ? 'single' : listOpen ? 'open' : 'collapsed'}
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        {isSinglePane ? (
          showDetail ? (
            detailPane
          ) : (
            listPane
          )
        ) : listOpen ? (
          <Resizable orientation="horizontal">
            <ResizablePanel
              id="conversation-list"
              defaultSize={defaultListWidth}
              minSize="240px"
              maxSize="420px"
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
        ) : (
          detailPane
        )}
      </div>
    </ConversationSplitContext.Provider>
  );
});
