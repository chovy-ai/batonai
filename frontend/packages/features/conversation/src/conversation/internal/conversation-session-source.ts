import type {
  IAgentConversationDataService,
  IConversationDraftDataService,
  ISkillDataService,
  Provider,
  Settings,
} from '@batonai/data-service';
import type { SessionSource } from '@batonai/session-base';

export interface ConversationSourceDeps {
  readonly conversationId: string;
  readonly provider: () => Provider;
  readonly settings: () => Settings;
  readonly conversationData: IAgentConversationDataService;
  readonly draftData: IConversationDraftDataService;
  readonly skillData: ISkillDataService;
  readonly onCompact: () => Promise<void>;
  readonly onSnapshotLoaded: (snapshot: {
    summary: Awaited<ReturnType<IAgentConversationDataService['getConversation']>>['conversation'];
    settings: Settings;
  }) => void;
}

const INITIAL_TURN_LIMIT = 40;

export function createConversationSessionSource(deps: ConversationSourceDeps): SessionSource {
  const { conversationId, conversationData, draftData, skillData } = deps;

  return {
    async loadSnapshot(signal) {
      const snapshot = await conversationData.getConversation(
        conversationId,
        INITIAL_TURN_LIMIT,
        signal,
      );
      deps.onSnapshotLoaded({
        summary: snapshot.conversation,
        settings: snapshot.settings,
      });
      return {
        turns: snapshot.turns,
        hasOlderTurns: snapshot.hasOlderTurns,
        queue: snapshot.queue,
        submissions: snapshot.submissions,
        lastSeq: snapshot.lastSeq,
        cwd: snapshot.conversation.cwd,
      };
    },
    loadOlderTurns(beforeIndex, limit, signal) {
      return conversationData.listTurns(conversationId, beforeIndex, limit, signal);
    },
    readTurnNavigation(query, signal) {
      return conversationData.getTurnNavigation(conversationId, query, signal);
    },
    subscribe(receive) {
      return conversationData.subscribeConversation(conversationId, (push) => {
        if (push.type === 'conversation.events' && push.events?.length) {
          receive(push.events, push.toSeq);
        }
      });
    },
    submit(item, clientRequestId) {
      return conversationData.submit(conversationId, item, clientRequestId);
    },
    steer(input) {
      return conversationData.steer(conversationId, input);
    },
    interruptTurn(turnId) {
      return conversationData.interruptTurn(conversationId, turnId);
    },
    answerInteraction(interactionId, answer) {
      return conversationData.answerInteraction(conversationId, interactionId, answer);
    },
    updateQueue(action, revision) {
      return conversationData.updateQueue(conversationId, action, revision);
    },
    async listWorkspaceDirectory(path, signal) {
      const dir = await conversationData.listWorkspaceDirectory(conversationId, path, signal);
      return dir.entries;
    },
    async listSkills(signal) {
      const provider = deps.provider();
      if (provider === 'antigravity') {
        const listed = await skillData.listSkills(signal);
        return listed.map((item) => ({
          id: item.skill.skillId,
          name: item.skill.name,
          description: item.skill.description,
        }));
      }
      const runtime = await skillData.listRuntimeSkills(provider, signal);
      return runtime.map((skill) => ({
        id: skill.path,
        name: skill.name,
        description: skill.description,
      }));
    },
    async runSlashCommand(command) {
      if (command === 'compact') {
        await deps.onCompact();
        return true;
      }
      return false;
    },
    readDraft() {
      const editor = draftData.read(conversationId).editor;
      if (!editor) {
        return undefined;
      }
      return {
        text: editor.text,
        files: editor.files,
        paths: editor.paths,
        pastedFileIds: editor.pastedFileIds ?? [],
        quote: editor.quote,
      };
    },
    saveDraft(draft) {
      draftData.saveEditor(conversationId, {
        text: draft.text,
        files: draft.files,
        paths: draft.paths,
        pastedFileIds: draft.pastedFileIds,
        quote: draft.quote,
        dirty: {},
      });
    },
    clearDraft() {
      draftData.remove(conversationId);
    },
  };
}
