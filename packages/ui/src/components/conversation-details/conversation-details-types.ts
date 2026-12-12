import type { RefObject } from 'react';
import type { PopoverCreateHandle } from '../popover/popover-create-handle';
import type { ParsedTodoItem } from '../work-activity/todo-write-parser';
import type { ThreadDetailsCardDensity, ThreadDetailsCardMode } from './thread-details-card';

export type DetailsSectionId =
  | 'workspace'
  | 'relationships'
  | 'tasks'
  | 'context'
  | 'limits'
  | 'resources';

export const ALL_DETAILS_SECTIONS: readonly DetailsSectionId[] = [
  'workspace',
  'relationships',
  'tasks',
  'context',
  'limits',
  'resources',
];

export interface DetailsResourceItem {
  readonly id: string;
  readonly kind: 'file' | 'change';
  readonly label: string;
  readonly path?: string;
  readonly seq?: number;
  readonly changeIndex?: number;
  readonly badge?: string;
}

export interface DetailsUsageWindow {
  readonly id: string;
  readonly label: string;
  readonly usedPercent: number;
  readonly resetsAt?: string;
  readonly paceRemainingPercent?: number;
  readonly paceLabel?: string;
}

export interface DetailsUsageSummary {
  readonly usedTokens: number;
  readonly limitTokens?: number;
  readonly inputTokens?: number;
  readonly cachedInputTokens?: number;
  readonly outputTokens?: number;
  readonly autoCompactThreshold?: number;
  readonly model?: string;
  readonly plan?: string;
  readonly stale?: boolean;
  readonly accountUnavailable?: boolean;
  readonly windows: readonly DetailsUsageWindow[];
}

export interface DetailsRelatedConversation {
  readonly id: string;
  readonly title: string;
  readonly relation: 'parent' | 'fork' | 'side';
}

export interface DetailsSubtaskItem {
  readonly taskId: string;
  readonly targetId: string;
  readonly title: string;
  readonly targetName?: string;
  readonly elapsedLabel?: string;
  readonly status:
    | 'queued'
    | 'running'
    | 'waiting_approval'
    | 'waiting_answer'
    | 'waiting_parent'
    | 'completed'
    | 'failed'
    | 'interrupted'
    | 'cancelled';
  readonly waiting?: boolean;
}

export interface ConversationDetailsPanelLabels {
  readonly title: string;
  readonly workingDirectory: string;
  readonly copyPath?: string;
  readonly copiedPath?: string;
  readonly openInEditor?: string;
  readonly relationships?: string;
  readonly sideChats?: string;
  readonly parentConversation?: string;
  readonly forkConversation?: string;
  readonly sideConversation?: string;
  readonly subtasks: string;
  readonly previousSubtasks?: string;
  readonly openSubtasks: string;
  readonly runningCount?: string;
  readonly waitingBadge?: string;
  readonly failedCount?: string;
  readonly statusRunning?: string;
  readonly statusQueued?: string;
  readonly statusWaiting?: string;
  readonly statusDone?: string;
  readonly statusFailed?: string;
  readonly statusStopped?: string;
  readonly tasks?: string;
  readonly tasksAllDone?: string;
  readonly context?: string;
  readonly contextUsedPercent?: string;
  readonly contextTokensDetail?: string;
  readonly contextInputTokens?: string;
  readonly contextOutputTokens?: string;
  readonly contextAutoCompact?: string;
  readonly usage: string;
  readonly usageLimits?: string;
  readonly usageLeft?: string;
  readonly usageResetsIn?: string;
  readonly usageStale?: string;
  readonly usageUnavailable?: string;
  readonly usageUnavailableHint?: string;
  readonly refreshUsage: string;
  readonly resources: string;
  readonly noResources: string;
  readonly showMore?: string;
  readonly showLess?: string;
  readonly loadMore?: string;
  readonly customizeSections?: string;
  readonly chooseWhatToShow?: string;
  readonly resetToDefault?: string;
}

export interface ConversationDetailsPanelProps {
  readonly cwd: string;
  readonly mode?: ThreadDetailsCardMode;
  readonly density?: ThreadDetailsCardDensity;
  readonly open?: boolean;
  readonly popoverHandle?: ReturnType<typeof PopoverCreateHandle>;
  readonly popoverAnchor?: RefObject<Element | null>;
  readonly onOpenChange?: (open: boolean) => void;
  readonly subtaskCount: number;
  readonly waitingSubtaskCount: number;
  readonly subtasks?: readonly DetailsSubtaskItem[];
  readonly relatedConversations?: readonly DetailsRelatedConversation[];
  readonly todos?: readonly ParsedTodoItem[];
  readonly usage?: DetailsUsageSummary;
  readonly resources: readonly DetailsResourceItem[];
  readonly hasMoreResources?: boolean;
  readonly visibleSections?: Readonly<Partial<Record<DetailsSectionId, boolean>>>;
  readonly labels: ConversationDetailsPanelLabels;
  readonly onOpenSubtasks: () => void;
  readonly onOpenSubtask?: (item: DetailsSubtaskItem) => void;
  readonly onNavigateConversation?: (conversationId: string) => void;
  readonly onOpenSideChat?: (conversationId: string, title: string) => void;
  readonly onOpenInEditor?: (cwd: string) => void;
  readonly onOpenResource?: (item: DetailsResourceItem) => void;
  readonly onLoadMoreResources?: () => void;
  readonly onRefreshUsage: () => void;
  readonly onToggleSection?: (section: DetailsSectionId, visible: boolean) => void;
  readonly onResetSections?: () => void;
}
