import type { ReactNode, Ref, UIEventHandler } from 'react';
import type {
  ConversationViewportPosition,
  GetConversationItemAnchor,
  GetConversationLocation,
} from './conversation-turn-position';

export interface ConversationViewportHandle {
  scrollToItem: (
    id: string,
    focusItem?: boolean,
    getLocation?: GetConversationLocation,
  ) => (() => void) | undefined;
  scrollToLatest: () => void;
  preservePosition: (detachFromEnd: boolean, target?: Element) => void;
}

export interface ConversationViewportProps {
  ref?: Ref<ConversationViewportHandle>;
  /** Stable presentation keys in display order. */
  itemIds: readonly string[];
  label: string;
  empty?: ReactNode;
  virtualized?: boolean;
  estimateItemHeight?: number;
  /** Optional nested visual anchor for centering and tracking a row. */
  getItemAnchor?: GetConversationItemAnchor;
  onScroll?: UIEventHandler<HTMLDivElement>;
  /** An omitted position starts the viewport in bottom-follow mode. */
  initialPosition?: ConversationViewportPosition;
  onPositionChange?: (position: ConversationViewportPosition | undefined) => void;
  /** Lets callers return from a historical window to the actual latest page. */
  onJumpToLatest?: () => void;
  /** Keeps the final queue row at the flow's bottom when the transcript is shorter than its viewport. */
  bottomItemId?: string;
  /**
   * Each rendered row receives its supplied ID in data-item-id. Mark a nested block with
   * data-conversation-anchor to keep it in place as other blocks in the same row resize.
   * Call preservePosition before changing a disclosure, optionally passing its trigger.
   */
  renderItem: (
    id: string,
    preservePosition: ConversationViewportHandle['preservePosition'],
  ) => ReactNode;
  renderNavigation?: (
    activeId: string | undefined,
    scrollToItem: (id: string, focusItem: boolean) => void,
  ) => ReactNode;
}
