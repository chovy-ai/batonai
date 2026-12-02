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
    const rows = projectTurnRows(this.entries, this.items);
    if (this.turn.status === 'running') {
      return rows;
    }
    const finalItemId = this.finalItemId;
    return rows.filter((row) => {
      if (row.type !== 'assistant_text' || row.id === finalItemId) {
        return true;
      }
      const item = this.items.get(row.id);
      return item?.kind !== 'assistant_text' || item.text.trim().length > 0;
    });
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
      (visible.length === 1 && first.type === 'assistant_text' && !this.items.get(first.id)?.text)
    );
  }

  get finalItemId(): string | undefined {
    if (this.turn.status === 'running') {
      return undefined;
    }
    const finalReply = this.itemIds.findLast((id) => {
      const item = this.items.get(id);
      return item?.kind === 'assistant_text' && !item.parentItemId && item.text.trim().length > 0;
    });
    if (finalReply || this.turn.status !== 'completed') {
      return finalReply;
    }
    if (
      this.itemIds.some((id) => {
        const item = this.items.get(id);
        return (
          item?.kind === 'image' &&
          !item.parentItemId &&
          item.status === 'completed' &&
          Boolean(item.data.fileId)
        );
      })
    ) {
      return undefined;
    }
    return this.itemIds.findLast((id) => {
      const item = this.items.get(id);
      return item?.kind === 'assistant_text' && !item.parentItemId && item.status === 'completed';
    });
  }

  get workCollapsed(): boolean {
    return this.turn.status === 'completed' && this.finalItemId !== undefined;
  }
}
