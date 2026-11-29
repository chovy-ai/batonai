import type { Turn } from '@batonai/data-service';
import { computed, makeAutoObservable, observable } from 'mobx';
import type { ITurnModel, SessionError, SessionFeedback } from '../session-base.interface';
import type { ItemModel } from './item-model';
import { projectTurnRows, type TurnEntry } from './project-turn-rows';

export class TurnModel implements ITurnModel {
  itemIds: string[] = [];
  messageIds: string[] = [];
  interactionIds: string[] = [];
  entries: TurnEntry[] = [];
  stopping = false;
  stopError?: SessionError;

  constructor(
    public turn: Turn,
    readonly items: ReadonlyMap<string, ItemModel>,
    readonly feedback?: SessionFeedback,
  ) {
    makeAutoObservable(this, {
      items: false,
      feedback: false,
      turn: observable.ref,
      itemIds: observable.shallow,
      messageIds: observable.shallow,
      interactionIds: observable.shallow,
      entries: observable.shallow,
      stopError: observable.ref,
      rows: computed.struct,
    });
  }

  get rows() {
    return projectTurnRows(this.entries, this.items);
  }

  get errorMessage(): string | undefined {
    return this.feedback?.turnError(this.turn);
  }

  get showProcessing(): boolean {
    if (this.turn.status !== 'running') {
      return false;
    }
    const visible = this.rows.filter((row) => row.type !== 'user_message');
    const first = visible[0];
    return (
      !first ||
      (visible.length === 1 &&
        first.type === 'assistant_text' &&
        !this.items.get(first.id)?.text &&
        first.reasoningIds.every((id) => !this.items.get(id)?.text))
    );
  }

  get finalItemId(): string | undefined {
    if (this.turn.status === 'running') {
      return undefined;
    }
    return this.itemIds.findLast((id) => {
      const item = this.items.get(id);
      return item?.kind === 'assistant_text' && !item.parentItemId && item.text.trim().length > 0;
    });
  }

  get workCollapsed(): boolean {
    return this.finalItemId !== undefined;
  }
}
