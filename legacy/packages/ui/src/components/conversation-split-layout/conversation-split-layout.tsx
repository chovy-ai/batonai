import { createContext, memo, type ReactNode, useContext, useMemo, useRef, useState } from 'react';
import { useContainerWidth } from '../../hooks/use-container-width';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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

interface ConversationSplitPanelsProps {
  readonly listPane: ReactNode;
  readonly detailPane: ReactNode;
  readonly showList: boolean;
  readonly showDetail: boolean;
  readonly defaultListWidth: number;
  readonly onResize: (size: { inPixels: number }) => void;
}

const ConversationSplitPanels = memo(function ConversationSplitPanels({
  listPane,
  detailPane,
  showList,
  showDetail,
  defaultListWidth,
  onResize,
}: ConversationSplitPanelsProps) {
  const t = useTranslator(uiMessages);
  // Capture the width on mount so onResize updating the parent's controlled state
  // does not change Panel's defaultSize and unregister/re-register the panel mid-drag.
  const [initialListWidth] = useState(defaultListWidth);
  const split = showList && showDetail;
  return (
    <Resizable orientation="horizontal" disabled={!split}>
      <ResizablePanel
        id="conversation-list"
        hidden={!showList}
        defaultSize={initialListWidth}
        minSize="240px"
        maxSize="420px"
        groupResizeBehavior="preserve-pixel-size"
        onResize={onResize}
      >
        {listPane}
      </ResizablePanel>
      <ResizableHandle label={t('conversationResizeList')} hidden={!split} />
      <ResizablePanel id="conversation-detail" minSize="320px" hidden={!showDetail}>
        {detailPane}
      </ResizablePanel>
    </Resizable>
  );
});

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
  defaultListWidth = 276,
  onListWidthChange,
}: ConversationSplitLayoutProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useContainerWidth(ref, 1024);
  const isSinglePane = width < 768;
  const listVisible = isSinglePane ? !showDetail : listOpen;
  const detailVisible = !isSinglePane || showDetail;
  const resize = usePersistCallback(({ inPixels }: { inPixels: number }) => {
    if (listVisible && detailVisible && inPixels > 0) {
      onListWidthChange?.(Math.round(inPixels));
    }
  });
  const contextValue = useMemo<ConversationSplitContextValue>(
    () => ({ isSinglePane }),
    [isSinglePane],
  );
  const listPane = (
    <div
      data-slot="conversation-split-list"
      className="flex size-full min-h-0 min-w-0 flex-col bg-background"
    >
      {list}
    </div>
  );
  const detailPane = (
    <div
      data-slot="conversation-split-detail"
      className="flex size-full min-h-0 min-w-0 flex-col bg-background"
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
        className="flex min-h-0 min-w-0 flex-1 flex-col [&>[data-slot=resizable]>[hidden]]:hidden!"
      >
        <ConversationSplitPanels
          listPane={listPane}
          detailPane={detailPane}
          showList={listVisible}
          showDetail={detailVisible}
          defaultListWidth={defaultListWidth}
          onResize={resize}
        />
      </div>
    </ConversationSplitContext.Provider>
  );
});
