export interface TimelineScrollState {
  readonly rowId?: string;
  readonly offsetWithinRow: number;
  readonly scrollTop: number;
  readonly atEnd: boolean;
}

const MAX_REMEMBERED_SESSIONS = 50;
const memory = new Map<string, TimelineScrollState>();

export function saveTimelineScrollState(sessionKey: string, state: TimelineScrollState): void {
  if (!sessionKey) {
    return;
  }
  if (memory.has(sessionKey)) {
    memory.delete(sessionKey);
  } else if (memory.size >= MAX_REMEMBERED_SESSIONS) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) {
      memory.delete(oldest);
    }
  }
  memory.set(sessionKey, state);
}

export function readTimelineScrollState(sessionKey: string): TimelineScrollState | undefined {
  if (!sessionKey) {
    return undefined;
  }
  return memory.get(sessionKey);
}
