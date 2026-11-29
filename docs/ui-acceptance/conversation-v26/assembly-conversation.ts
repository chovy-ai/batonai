import { runInAction } from 'mobx';
import { ItemModel } from '../../../packages/session-base/src/session-base/impl/item-model';
import { MessageModel } from '../../../packages/session-base/src/session-base/impl/message-model';
import { SessionModel } from '../../../packages/session-base/src/session-base/impl/session-model';
import { TurnModel } from '../../../packages/session-base/src/session-base/impl/turn-model';
import { assemblyWorkSequence } from './assembly-work';

/** v26 content goes through the same model projection and feature views as a live conversation. */
export function assemblyConversation(variant: string) {
  const model = Object.assign(new SessionModel(), {
    summary: undefined as
      | import('../../../packages/data-service/src').ConversationSummary
      | undefined,
    settings: {} as import('../../../packages/data-service/src').Settings,
  });
  const threePane = variant === 'three-pane';
  const delegated = variant === 'delegated';
  runInAction(() => {
    model.summary = {
      conversationId: 'stream',
      listSeq: 1,
      provider: 'claude',
      title: threePane ? 'Align 3-pane header & resource panel' : 'Align workspace & queue',
      cwd: threePane ? '/a/batonai' : '/a/new-multica',
      status: threePane ? 'idle' : 'running',
      archived: false,
      pinned: false,
      queueCount: threePane ? 0 : 2,
      pendingInteractionCount: 0,
      lastMessagePreview: '',
      createdAt: '2026-11-28T05:20:00Z',
      updatedAt: '2026-11-28T05:29:00Z',
      readCompletionSeq: 0,
      parentConversationId: delegated ? 'parent' : undefined,
      fork: threePane
        ? { sourceConversationId: 'ui-scale', sourceTurnId: 'scale-turn' }
        : undefined,
    };
    model.settings = {
      model: 'sonnet',
      reasoningEffort: 'high',
      serviceTier: '',
      permissionMode: 'default',
    };
    model.sync = { status: 'live' };
    model.seq = 10;
    const prompts = threePane
      ? [
          'Align the detail header, side panel, and ⌘K menu with one visual spec.\nRemove the redundant working directory button from the detail header.',
        ]
      : [
          'Make the right resource card occupy its own space.',
          'Also polish the inline queued bubble states.',
        ];
    prompts.forEach((text, index) => {
      const turnId = `turn-${index + 1}`,
        messageId = `message-${index + 1}`;
      const running = !threePane && index === 1;
      const turn = new TurnModel(
        {
          turnId,
          index: index + 1,
          status: running ? 'running' : 'completed',
          startedAt: '2026-11-28T05:26:00Z',
          completedAt: running ? undefined : '2026-11-28T05:26:18.200Z',
        },
        model.items,
      );
      model.messages.set(
        messageId,
        new MessageModel({
          messageId,
          turnId,
          submissionId: `sent-${index}`,
          role: 'user',
          text,
          files: [],
          paths: [],
          steered: false,
          createdAt: '2026-11-28T05:26:00Z',
        }),
      );
      turn.messageIds.push(messageId);
      turn.entries.push({ type: 'user_message', id: messageId, seq: index * 4 });
      const itemId = `reply-${index + 1}`;
      const replySeq = assemblyWorkSequence(model, turn, variant, index);
      const reply = assemblyReply(threePane, running);
      model.items.set(
        itemId,
        new ItemModel(
          {
            itemId,
            kind: 'assistant_text',
            status: running ? 'in_progress' : 'completed',
            text: reply,
          },
          replySeq,
          replySeq,
        ),
      );
      turn.itemIds.push(itemId);
      turn.entries.push({ type: 'item', id: itemId, seq: replySeq });
      model.turns.set(turnId, turn);
      model.turnIds.push(turnId);
    });
    if (!threePane && !delegated) {
      model.queue = { revision: 2, paused: false, submissionIds: ['queue-1', 'queue-2'] };
      [
        'Run typecheck and unit tests after editing',
        'Summarize UI token updates into design.md',
      ].forEach((text, index) => {
        const submissionId = `queue-${index + 1}`;
        model.submissions.set(submissionId, {
          submissionId,
          revision: 1,
          status: 'queued',
          item: { text, files: [], paths: [] },
          createdAt: '2026-11-28T05:29:00Z',
        });
      });
    }
  });
  return model;
}

function assemblyReply(threePane: boolean, running: boolean) {
  return threePane
    ? 'Aligned the 3-pane header and shared overlays:\n\n- Unified all three top headers to 44px height to remove misalignment;\n- Simplified detail header to "Changes / … / Right panel toggle";\n- Switched right panel to underline tabs; see Diff on the right.'
    : running
      ? 'Refining stream-bottom queued bubbles & in-place edit…'
      : 'Done — the resource overview card now lives in a dedicated 280px right column, so the  \nconversation turns, user bubbles, inline queued bubbles, and composer share one 740px  \ncolumn with zero overlap. Clicking Changes, Files, or Preview expands the full inspector.';
}
