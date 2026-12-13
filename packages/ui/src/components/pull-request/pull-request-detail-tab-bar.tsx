import {
  type FocusEvent,
  memo,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Toggle } from '../toggle/toggle';
import { ToggleGroup } from '../toggle-group/toggle-group';

export type PullRequestDetailTabId = 'summary' | 'timeline' | 'code';

export interface PullRequestDetailTabItem {
  readonly id: PullRequestDetailTabId;
  readonly label: string;
  readonly count?: number;
}

export interface PullRequestDetailTabBarProps {
  readonly tabs: readonly PullRequestDetailTabItem[];
  readonly value: PullRequestDetailTabId;
  readonly ariaLabel?: string;
  readonly inert?: boolean;
  readonly rightSlot?: ReactNode;
  readonly children?: ReactNode;
  readonly onValueChange?: (tab: PullRequestDetailTabId) => void;
  readonly onTabIntent?: (tab: PullRequestDetailTabId) => void;
}

const POINTER_INTENT_DELAY_MS = 150;

export const PullRequestDetailTabBar = memo(function PullRequestDetailTabBar({
  tabs,
  value,
  ariaLabel = 'Pull request tabs',
  inert,
  rightSlot,
  children,
  onValueChange,
  onTabIntent,
}: PullRequestDetailTabBarProps) {
  const pointerIntentRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (pointerIntentRef.current) {
        clearTimeout(pointerIntentRef.current);
      }
    };
  }, []);

  const groupValue = useMemo(() => [value], [value]);

  const handleGroupValueChange = usePersistCallback((next: readonly string[]) => {
    const nextTab = tabs.find((item) => item.id === next[0])?.id;
    if (nextTab && nextTab !== value) {
      onValueChange?.(nextTab);
    }
  });

  const handlePointerEnter = usePersistCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (!onTabIntent) {
      return;
    }
    const tabId = event.currentTarget.dataset.tab as PullRequestDetailTabId | undefined;
    if (!tabId) {
      return;
    }
    clearTimeout(pointerIntentRef.current);
    pointerIntentRef.current = setTimeout(() => {
      onTabIntent(tabId);
    }, POINTER_INTENT_DELAY_MS);
  });

  const handlePointerLeave = usePersistCallback(() => {
    clearTimeout(pointerIntentRef.current);
  });

  const handleFocus = usePersistCallback((event: FocusEvent<HTMLButtonElement>) => {
    if (!onTabIntent) {
      return;
    }
    const tabId = event.currentTarget.dataset.tab as PullRequestDetailTabId | undefined;
    if (tabId) {
      onTabIntent(tabId);
    }
  });

  return (
    <nav
      className="col-span-2 flex min-w-0 flex-wrap items-center gap-2 border-t border-border/60 px-4 py-2"
      aria-label={ariaLabel}
      inert={inert}
    >
      <ToggleGroup
        className="shrink-0"
        size="segmented"
        variant="segmented"
        value={groupValue}
        onValueChange={handleGroupValueChange}
      >
        {tabs.map((tab) => (
          <Toggle
            key={tab.id}
            value={tab.id}
            data-tab={tab.id}
            onPointerEnter={onTabIntent ? handlePointerEnter : undefined}
            onPointerLeave={onTabIntent ? handlePointerLeave : undefined}
            onFocus={onTabIntent ? handleFocus : undefined}
          >
            {tab.label}
          </Toggle>
        ))}
      </ToggleGroup>
      {rightSlot ?? children}
    </nav>
  );
});
