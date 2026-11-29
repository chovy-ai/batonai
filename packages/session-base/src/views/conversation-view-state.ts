const scopes = new WeakMap<object, Map<string, DetailState>>();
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
export function conversationDetailState(scope: object, id: string): DetailState {
  let details = scopes.get(scope);
  if (!details) {
    details = new Map();
    scopes.set(scope, details);
  }
  let state = details.get(id);
  if (!state) {
    state = {};
    details.set(id, state);
  }
  return state;
}
