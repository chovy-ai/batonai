import type { ConversationSummary } from '@batonai/data-service';
import type { IItemModel, ISessionModel } from '@batonai/session-base';
import { makeAutoObservable, observable } from 'mobx';
import { defaultSettings } from '../../common/settings';
import type { IConversationModel } from '../agent-conversation.interface';
export class ConversationModel implements IConversationModel {
  summary?: ConversationSummary;
  settings = defaultSettings;
  constructor(readonly session: ISessionModel) {
    makeAutoObservable(this, { session: false, summary: observable.ref, settings: observable.ref });
  }
  get seq() {
    return this.session.seq;
  }
  get turnIds() {
    return this.session.turnIds;
  }
  get orderedTurnIds() {
    return this.session.orderedTurnIds;
  }
  get recentTurnIds() {
    return this.session.recentTurnIds;
  }
  get navigationEntries() {
    return this.session.navigationEntries;
  }
  get turns() {
    return this.session.turns;
  }
  get items() {
    return this.session.items;
  }
  get messages() {
    return this.session.messages;
  }
  get interactions() {
    return this.session.interactions;
  }
  get submissions() {
    return this.session.submissions;
  }
  get queue() {
    return this.session.queue;
  }
  get queueErrorMessage() {
    return this.session.queueErrorMessage;
  }
  get hasOlderTurns() {
    return this.session.hasOlderTurns;
  }
  get sync() {
    return this.session.sync;
  }
  get pending() {
    return this.session.pending;
  }
  get pendingApprovalIds() {
    return this.session.pendingApprovalIds;
  }
  get commandError() {
    return this.session.commandError;
  }
  get olderError() {
    return this.session.olderError;
  }
  get capabilities() {
    return this.session.capabilities;
  }
  get loadingOlder() {
    return this.session.loadingOlder;
  }
  get delegationSources(): ReadonlyMap<string, string> {
    const sources = new Map<string, string>();
    let titles: ReadonlyMap<string, string | undefined> | undefined;
    for (const [messageId, { message }] of this.messages) {
      if (message.kind !== 'delegation') {
        continue;
      }
      titles ??= delegationTitles(this.items.values());
      const child =
        this.submissions.get(message.submissionId)?.item.childConversationId ??
        childByTitle(titles, message.text);
      if (child) {
        sources.set(messageId, child);
      }
    }
    return sources;
  }
}
/** Maps each loaded delegation title to its conversation; a title used twice maps to undefined. */
function delegationTitles(items: Iterable<IItemModel>): Map<string, string | undefined> {
  const titles = new Map<string, string | undefined>();
  for (const { kind, text, data } of items) {
    const child = data.owner?.id;
    if (kind !== 'delegation' || !text || !child) {
      continue;
    }
    titles.set(text, titles.has(text) && titles.get(text) !== child ? undefined : child);
  }
  return titles;
}

/**
 * The daemon writes wake messages as 子任务「<title>」<outcome> and keeps the child only on the
 * submission, which is dropped once a reload no longer returns it. Match the title only when one
 * loaded delegation has it.
 */
function childByTitle(
  titles: ReadonlyMap<string, string | undefined>,
  text: string,
): string | undefined {
  let match: string | undefined;
  for (const [title, child] of titles) {
    if (text.startsWith(`子任务「${title}」`)) {
      if (!child || (match && match !== child)) {
        return undefined;
      }
      match = child;
    }
  }
  return match;
}
