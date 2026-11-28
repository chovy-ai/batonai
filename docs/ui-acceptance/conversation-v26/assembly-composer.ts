import type {
  ComposerDraft,
  IAgentConversationDataService,
  IConversationDraftDataService,
  IFileDataService,
  QueueAction,
} from '@batonai/data-service';
import { ConversationCommandManager } from '../../../packages/features/agent-conversation/src/agent-conversation/impl/conversation-command-manager';
import type { ConversationModel } from '../../../packages/features/agent-conversation/src/agent-conversation/impl/conversation-model';
import { ComposerService } from '../../../packages/features/agent-conversation/src/composer/impl/composer-service';
import { DaemonRequestError, type IHostFileService, StatusCode } from '../../../packages/infra/src';

/** Production composer and command state machines; only persistence and daemon transport are fixture adapters. */
export function assemblyComposer(conversation: ConversationModel) {
  const editors = new Map<string, ComposerDraft>();
  const drafts = {
    read: (id: string) => ({ editor: editors.get(id), pending: [] }),
    saveEditor: (id: string, draft: ComposerDraft) => {
      editors.set(id, draft);
    },
  } as IConversationDraftDataService;
  const data = {
    async updateQueue(_id: string, action: QueueAction, revision: number) {
      if (revision !== conversation.queue.revision) {
        throw new DaemonRequestError(StatusCode.queueRevisionMismatch, 'Queue changed');
      }
      if (
        action.type !== 'replace' ||
        !conversation.queue.submissionIds.includes(action.submissionId)
      ) {
        throw new Error('Fixture only accepts an existing queue replacement');
      }
      return { ...conversation.queue, revision: revision + 1 };
    },
    getQueue: async () => ({
      queue: conversation.queue,
      submissions: [...conversation.submissions.values()],
    }),
  } as IAgentConversationDataService;
  const input = new ComposerService(
    data,
    {} as IFileDataService,
    { getPathForFile: () => undefined } as IHostFileService,
    drafts,
  );
  input.init('stream', conversation.settings);
  const commands = new ConversationCommandManager('stream', conversation, data, drafts);
  return {
    composer: (id: string) => input.composer(id),
    canSend: (id: string) => input.canSend(id),
    setText: (id: string, text: string) => input.setText(id, text),
    setQuote: (id: string, quote?: string) => input.setQuote(id, quote),
    async editQueued(id: string, submissionId: string, revision: number) {
      const item = conversation.submissions.get(submissionId)?.item;
      return item ? input.beginQueueEdit(id, submissionId, revision, item) : false;
    },
    cancelQueuedEdit: (id: string) => input.cancelQueueEdit(id),
    async send(id: string) {
      const edit = input.prepareQueueEdit(id);
      if (edit) {
        const saved = await commands.updateQueue(
          { type: 'replace', submissionId: edit.submissionId, item: edit.item },
          edit.revision,
        );
        input.finishQueueEdit(id, saved);
      }
    },
  };
}
