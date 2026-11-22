const scopes = new WeakMap<object, ConversationViewState>();

export interface HistoryRange {
  readonly start: number;
  readonly end: number;
  readonly hasEarlier: boolean;
  readonly hasLater: boolean;
}

interface DetailState {
  scrollTop?: number;
  history?: HistoryRange;
}

interface ConversationViewState {
  groups: Map<string, { open: boolean; limit: number }>;
  details: Map<string, DetailState>;
  archived: boolean;
  listWidth?: number;
}

export function conversationViewState(scope: object): ConversationViewState {
  const current = scopes.get(scope);
  if (current) {
    return current;
  }
  const state = { groups: new Map(), details: new Map(), archived: false };
  scopes.set(scope, state);
  return state;
}

export function conversationDetailState(scope: object, id: string): DetailState {
  const details = conversationViewState(scope).details;
  const current = details.get(id);
  if (current) {
    return current;
  }
  const state: DetailState = {};
  details.set(id, state);
  return state;
}
