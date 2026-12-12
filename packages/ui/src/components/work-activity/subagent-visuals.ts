export type SubagentRowStatus =
  | 'in_progress'
  | 'running'
  | 'queued'
  | 'waiting_approval'
  | 'waiting_answer'
  | 'waiting_parent'
  | 'completed'
  | 'failed'
  | 'declined'
  | 'cancelled';

export interface SubagentStatusMeta {
  readonly dotClass: string;
  readonly label: string;
  readonly running: boolean;
  readonly waiting: boolean;
  readonly failed: boolean;
}

export function resolveSubagentStatusMeta(status: SubagentRowStatus): SubagentStatusMeta {
  switch (status) {
    case 'in_progress':
    case 'running':
    case 'queued':
      return {
        dotClass: 'bg-info',
        label: status === 'queued' ? 'Queued' : 'Running',
        running: true,
        waiting: false,
        failed: false,
      };
    case 'waiting_approval':
    case 'waiting_answer':
    case 'waiting_parent':
      return {
        dotClass: 'bg-warning',
        label:
          status === 'waiting_approval'
            ? 'Waiting approval'
            : status === 'waiting_answer'
              ? 'Waiting answer'
              : 'Waiting',
        running: false,
        waiting: true,
        failed: false,
      };
    case 'completed':
      return {
        dotClass: 'bg-success',
        label: 'Completed',
        running: false,
        waiting: false,
        failed: false,
      };
    case 'failed':
      return {
        dotClass: 'bg-destructive',
        label: 'Failed',
        running: false,
        waiting: false,
        failed: true,
      };
    default:
      return {
        dotClass: 'bg-muted-foreground/60',
        label: status === 'declined' ? 'Declined' : 'Cancelled',
        running: false,
        waiting: false,
        failed: false,
      };
  }
}

export type ProviderBrandKind = 'claude' | 'openai' | 'antigravity' | 'generic';

export function buildSubagentTooltip(input: {
  title: string;
  provider?: string;
  statusLabel: string;
  rounds?: number;
  detail?: string;
}): string {
  return [
    input.title,
    input.provider ? `(${input.provider})` : undefined,
    input.statusLabel,
    input.rounds ? `${input.rounds} rounds` : undefined,
    input.detail,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function resolveProviderBrand(provider?: string): ProviderBrandKind {
  if (!provider) {
    return 'generic';
  }
  const lower = provider.toLowerCase();
  if (lower.includes('claude') || lower.includes('anthropic')) {
    return 'claude';
  }
  if (lower.includes('openai') || lower.includes('codex') || lower.includes('gpt')) {
    return 'openai';
  }
  if (lower.includes('antigravity') || lower.includes('gemini') || lower.includes('google')) {
    return 'antigravity';
  }
  return 'generic';
}
