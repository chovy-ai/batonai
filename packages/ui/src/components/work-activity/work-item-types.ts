export interface WorkItemFileChange {
  readonly path: string;
  readonly kind: 'add' | 'delete' | 'update' | 'move';
  readonly movePath?: string;
  readonly evidence?: string;
  readonly diff?: string;
  readonly index?: number;
}

export interface WorkItemErrorView {
  readonly code?: number;
  readonly msg: string;
}

export interface WorkItemView {
  readonly id: string;
  readonly kind:
    | 'reasoning'
    | 'command'
    | 'file_change'
    | 'tool_call'
    | 'image'
    | 'background_task';
  readonly status: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  readonly title: string;
  readonly text?: string;
  readonly command?: string;
  readonly cwd?: string;
  readonly output?: string;
  readonly exitCode?: number;
  readonly tool?: string;
  readonly server?: string;
  readonly input?: unknown;
  readonly result?: unknown;
  readonly error?: WorkItemErrorView;
  readonly durationMs?: number;
  readonly elapsedMs?: number;
  readonly startedAt?: string;
  readonly createdAt?: string;
  readonly changes?: readonly WorkItemFileChange[];
  readonly changesIncomplete?: boolean;
  readonly imageUrl?: string;
}
