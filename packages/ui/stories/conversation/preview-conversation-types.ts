import type { RunStatusValue } from '@batonai/ui/components';
import type { DateInput } from '@batonai/ui/format';

export type ConversationPart =
  | {
      id: string;
      kind: 'reply';
      markdown: string;
      /** Identifies the confirmed final reply for the turn. */
      final?: boolean;
    }
  | { id: string; kind: 'thinking'; text: string }
  | {
      id: string;
      kind: 'tool';
      title: string;
      status: RunStatusValue;
      command?: string;
      output?: string;
    };

/** A rendered turn with a stable ID and parts in display order. Replace snapshots as output arrives. */
export interface ConversationTurn {
  id: string;
  prompt?: string;
  attachments?: readonly string[];
  parts: readonly ConversationPart[];
  status: RunStatusValue;
  error?: string;
  /** Elapsed time supplied by the caller for the current or settled turn. */
  elapsedMs?: number;
  submittedAt?: DateInput;
  completedAt?: DateInput;
}
