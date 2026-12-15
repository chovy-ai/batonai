import type {
  ConversationEvent,
  IFileDataService,
  IResourceDataService,
  TurnContent,
} from '@batonai/data-service';
import { describe, expect, it, vi } from 'vitest';
import type { ComposerTarget, IComposerService } from '../../composer';
import type { SessionSource } from '../contract/session.interface';
import { SessionService } from './session-service';

function makeTurn(turnId: string, index: number, text: string): TurnContent {
  return {
    turn: {
      turnId,
      index,
      status: 'completed',
      startedAt: '2026-12-12T00:00:00Z',
    },
    messages: [
      {
        messageId: `m-${turnId}`,
        turnId,
        role: 'user',
        submissionId: `s-${turnId}`,
        text,
        attachments: [],
        steered: false,
        createdAt: '2026-12-12T00:00:00Z',
      },
    ],
    events: [
      {
        seq: index * 10 + 1,
        turnId,
        turnSeq: 1,
        itemId: `r-${turnId}`,
        final: true,
        createdAt: '2026-12-12T00:00:01Z',
        firstSeq: index * 10 + 1,
        firstAt: '2026-12-12T00:00:01Z',
        type: 'item.completed',
        payload: {
          itemId: `r-${turnId}`,
          kind: 'reasoning',
          status: 'completed',
          text: 'Thinking...',
        },
      },
      {
        seq: index * 10 + 2,
        turnId,
        turnSeq: 2,
        itemId: `a-${turnId}`,
        final: true,
        createdAt: '2026-12-12T00:00:02Z',
        firstSeq: index * 10 + 2,
        firstAt: '2026-12-12T00:00:02Z',
        type: 'item.completed',
        payload: {
          itemId: `a-${turnId}`,
          kind: 'assistant_text',
          status: 'completed',
          text: `Reply to ${text}`,
        },
      },
    ],
    interactions: [],
  };
}

describe('SessionService', () => {
  it('builds timeline entries, streams deltas, paginates, finds, and edits queue safely', async () => {
    let pushEvents: ((events: readonly ConversationEvent[], toSeq: number) => void) | undefined;

    const fileData: IFileDataService = {
      _serviceBrand: undefined,
      upload: vi.fn(),
      importFile: vi.fn(),
      fileUrl: vi.fn((id) => `/files/${id}`),
      readFile: vi.fn(),
      readImage: vi.fn(),
    };
    const resourceData: IResourceDataService = {
      _serviceBrand: undefined,
      available: true,
      upload: vi.fn().mockResolvedValue({
        resourceId: 'res-1',
        name: 'pasted.txt',
        mimeType: 'text/plain',
        size: 6000,
      }),
      accessUrls: vi.fn(
        async (ids: readonly string[]) => new Map(ids.map((id) => [id, `https://cos/${id}`])),
      ),
    };

    const source: SessionSource = {
      loadSnapshot: vi.fn().mockResolvedValue({
        turns: [makeTurn('t2', 1, 'Second prompt')],
        hasOlderTurns: true,
        queue: { revision: 1, paused: false, submissionIds: ['sub-q1'] },
        submissions: [
          {
            submissionId: 'sub-q1',
            status: 'queued',
            input: { text: 'Queued item', attachments: [] },
            createdAt: '2026-12-12T00:01:00Z',
          },
        ],
        lastSeq: 20,
        cwd: '/repo',
      }),
      loadOlderTurns: vi.fn().mockResolvedValue({
        turns: [makeTurn('t1', 0, 'First prompt')],
        hasOlderTurns: false,
      }),
      subscribe: vi.fn((receive) => {
        pushEvents = receive;
        return { dispose: vi.fn(), ready: Promise.resolve(true) };
      }),
      submit: vi.fn().mockResolvedValue({
        submission: {
          submissionId: 'sub-new',
          status: 'attached',
          input: { text: 'Hello', attachments: [] },
          createdAt: '2026-12-12T00:02:00Z',
        },
        queue: { revision: 2, paused: false, submissionIds: ['sub-q1'] },
      }),
      steer: vi.fn().mockResolvedValue({
        message: {
          messageId: 'steer-1',
          turnId: 't3',
          role: 'user',
          submissionId: 'sub-steer',
          text: 'Steer now',
          attachments: [],
          steered: true,
          createdAt: '2026-12-12T00:03:00Z',
        },
      }),
      interruptTurn: vi.fn().mockResolvedValue(undefined),
      answerInteraction: vi.fn().mockResolvedValue(undefined),
      updateQueue: vi
        .fn()
        .mockResolvedValue({ revision: 3, paused: true, submissionIds: ['sub-q1'] }),
    };

    let target: ComposerTarget | undefined;
    const composers = {
      open: vi.fn((_key: string, opened: ComposerTarget) => {
        target = opened;
      }),
      destroy: vi.fn(),
    } as unknown as IComposerService;
    const service = new SessionService(fileData, resourceData, composers);
    await service.open('c1', source);
    const model = service.session('c1');
    expect(composers.open).toHaveBeenCalledWith('c1', expect.anything());
    // The source has no draft storage, so neither has the composer.
    expect(target?.saveDraft).toBeUndefined();
    expect(model?.timelineEntries.map((entry) => entry.kind)).toEqual([
      'user_message',
      'work_group',
      'assistant_text',
    ]);

    // Load older turn
    await service.loadOlder('c1');
    expect(model?.turns.map((turn) => turn.turn.turnId)).toEqual(['t1', 't2']);
    expect(model?.hasOlderTurns).toBe(false);

    // Find in conversation
    service.setFindOpen('c1', true);
    service.setFindQuery('c1', 'First prompt');
    expect(model?.findMatchIds.length).toBeGreaterThan(0);

    // Stream live turn & item delta (in-place MobX update keeps item identity & cached turn timeline)
    pushEvents?.(
      [
        {
          seq: 21,
          turnId: 't3',
          turnSeq: 1,
          itemId: '',
          final: false,
          createdAt: '2026-12-12T00:02:00Z',
          firstSeq: 21,
          firstAt: '2026-12-12T00:02:00Z',
          type: 'turn.started',
          payload: { turnId: 't3', index: 2, status: 'running', startedAt: '2026-12-12T00:02:00Z' },
        },
        {
          seq: 22,
          turnId: 't3',
          turnSeq: 2,
          itemId: 'a3',
          final: false,
          createdAt: '2026-12-12T00:02:01Z',
          firstSeq: 22,
          firstAt: '2026-12-12T00:02:01Z',
          type: 'item.started',
          payload: { itemId: 'a3', kind: 'assistant_text', status: 'in_progress', text: 'Hel' },
        },
      ],
      22,
    );
    const itemBeforeDelta = model?.itemsById.get('a3');
    pushEvents?.(
      [
        {
          seq: 23,
          turnId: 't3',
          turnSeq: 3,
          itemId: 'a3',
          final: false,
          createdAt: '2026-12-12T00:02:02Z',
          firstSeq: 22,
          firstAt: '2026-12-12T00:02:01Z',
          type: 'item.delta',
          payload: { field: 'text', text: 'lo!' },
        },
      ],
      23,
    );
    expect(model?.isRunning).toBe(true);
    expect(model?.itemsById.get('a3')).toBe(itemBeforeDelta);
    expect(service.findItemEventSeq('c1', 'a3')).toBe(23);
    const lastEntry = model?.timelineEntries.at(-1);
    expect(lastEntry?.kind === 'assistant_text' ? lastEntry.item.text : '').toBe('Hello!');

    // Attachment previews are signed once, in a batch.
    expect(service.attachmentUrl('res-1')).toBeUndefined();
    await vi.waitFor(() => expect(service.attachmentUrl('res-1')).toBe('https://cos/res-1'));
    expect(resourceData.accessUrls).toHaveBeenCalledTimes(1);

    // The composer sends through the source; the session keeps what it showed for the message.
    const citation = {
      id: 'cit-1',
      messageId: 'a-t2',
      text: 'Reply to Second prompt',
      start: 0,
      end: 22,
      prefix: '',
      suffix: '',
    };
    const references = [{ kind: 'session' as const, id: 'side-1', label: 'Side chat', offset: 9 }];
    await target?.send({
      input: { text: 'Formatted prompt', attachments: [], references },
      citations: [citation],
      displayText: 'Follow up',
    });
    expect(source.submit).toHaveBeenCalledWith(
      { text: 'Formatted prompt', attachments: [], references },
      expect.any(String),
    );
    expect(model?.messageCitations['sub-new']).toEqual([citation]);
    expect(model?.messageDisplayText['sub-new']).toBe('Follow up');
    expect(model?.queue.revision).toBe(2);

    await target?.steer?.({
      input: { text: 'Steer now', attachments: [] },
      citations: [citation],
      displayText: 'Steer prompt',
    });
    expect(source.steer).toHaveBeenCalledWith({ text: 'Steer now', attachments: [] });
    expect(model?.messageDisplayText['sub-steer']).toBe('Steer prompt');

    await target?.replaceQueued?.('sub-q1', { text: 'Edited', attachments: [] });
    expect(source.updateQueue).toHaveBeenCalledWith(
      { type: 'replace', submissionId: 'sub-q1', input: { text: 'Edited', attachments: [] } },
      2,
    );
    expect(model?.queue.revision).toBe(3);

    // Cached diff & consecutive delegations group
    service.cacheChangeDiff('c1', 'item-diff', 0, '@@ -1 +1 @@\n-old\n+new');
    expect(model?.loadedChangeDiffs['item-diff:0']).toBe('@@ -1 +1 @@\n-old\n+new');
    pushEvents?.(
      [
        {
          seq: 24,
          turnId: 't3',
          turnSeq: 4,
          itemId: 'del-1',
          final: true,
          createdAt: '2026-12-12T00:02:03Z',
          firstSeq: 24,
          firstAt: '2026-12-12T00:02:03Z',
          type: 'item.completed',
          payload: {
            itemId: 'del-1',
            kind: 'delegation',
            status: 'completed',
            sessionId: 'sub-1',
            text: 'Task 1',
          },
        },
        {
          seq: 25,
          turnId: 't3',
          turnSeq: 5,
          itemId: 'del-2',
          final: true,
          createdAt: '2026-12-12T00:02:04Z',
          firstSeq: 25,
          firstAt: '2026-12-12T00:02:04Z',
          type: 'item.completed',
          payload: {
            itemId: 'del-2',
            kind: 'delegation',
            status: 'completed',
            sessionId: 'sub-2',
            text: 'Task 2',
          },
        },
      ],
      25,
    );
    const grouped = model?.timelineEntries.find((e) => e.kind === 'delegation_group');
    expect(grouped?.kind === 'delegation_group' ? grouped.items.length : 0).toBe(2);

    // Live interaction.resolved with minimal payload preserves request details from interaction.requested.
    pushEvents?.(
      [
        {
          seq: 26,
          turnId: 't3',
          turnSeq: 6,
          itemId: 'cmd-1',
          final: false,
          createdAt: '2026-12-12T00:02:05Z',
          firstSeq: 26,
          firstAt: '2026-12-12T00:02:05Z',
          type: 'interaction.requested',
          payload: {
            interactionId: 'int-live-1',
            turnId: 't3',
            itemId: 'cmd-1',
            kind: 'approval',
            status: 'pending',
            detached: false,
            request: { tool: 'pwd', command: 'pwd', cwd: '', paths: [], reason: '', input: {} },
            createdAt: '2026-12-12T00:02:05Z',
          },
        },
        {
          seq: 27,
          turnId: 't3',
          turnSeq: 7,
          itemId: '',
          final: false,
          createdAt: '2026-12-12T00:02:06Z',
          firstSeq: 27,
          firstAt: '2026-12-12T00:02:06Z',
          type: 'interaction.resolved',
          payload: {
            interactionId: 'int-live-1',
            turnId: 't3',
            kind: 'approval',
            status: 'approved',
            detached: false,
            request: { tool: '', command: '', cwd: '', paths: [], reason: '', input: undefined },
            createdAt: '2026-12-12T00:02:06Z',
            resolvedAt: '2026-12-12T00:02:06Z',
          },
        },
      ],
      27,
    );
    const turn3 = model?.turns.find((t) => t.turn.turnId === 't3');
    const mergedInt = turn3?.interactions.find((i) => i.interactionId === 'int-live-1');
    expect(mergedInt?.status).toBe('approved');
    expect(mergedInt?.request).toMatchObject({ tool: 'pwd', command: 'pwd' });

    service.destroy('c1');
    expect(composers.destroy).toHaveBeenCalledWith('c1');
    service.dispose();
  });

  it('preserves user message when message.created arrives before turn.started and keeps resolved interactions in chronological order', async () => {
    let pushEvents: ((events: readonly ConversationEvent[], toSeq: number) => void) | undefined;

    const fileData = {
      _serviceBrand: undefined,
      upload: vi.fn(),
      importFile: vi.fn(),
      fileUrl: vi.fn((id: string) => `/files/${id}`),
      readFile: vi.fn(),
      readImage: vi.fn(),
    } as unknown as IFileDataService;
    const resourceData = {
      _serviceBrand: undefined,
      available: false,
      upload: vi.fn(),
      accessUrls: vi.fn(async () => new Map()),
    } as unknown as IResourceDataService;
    const composers = {
      open: vi.fn(),
      destroy: vi.fn(),
    } as unknown as IComposerService;

    const source: SessionSource = {
      loadSnapshot: vi.fn().mockResolvedValue({
        turns: [makeTurn('t1', 1, 'hi')],
        hasOlderTurns: false,
        queue: { revision: 1, paused: false, submissionIds: [] },
        submissions: [],
        lastSeq: 12,
        cwd: '/workspace',
      }),
      loadOlderTurns: vi.fn().mockResolvedValue({ turns: [], hasOlderTurns: false }),
      subscribe: vi.fn((receive) => {
        pushEvents = receive;
        return { dispose: vi.fn(), ready: Promise.resolve(true) };
      }),
      submit: vi.fn().mockResolvedValue({
        submission: {
          submissionId: 's-unused',
          status: 'attached',
          input: { text: '', attachments: [] },
          createdAt: '2026-12-15T15:02:00Z',
        },
        queue: { revision: 1, paused: false, submissionIds: [] },
      }),
      steer: vi.fn().mockResolvedValue({
        message: {
          messageId: 'm-steer',
          turnId: 't2',
          role: 'user',
          submissionId: 's-steer',
          text: '',
          attachments: [],
          steered: true,
          createdAt: '2026-12-15T15:02:00Z',
        },
      }),
      interruptTurn: vi.fn().mockResolvedValue(undefined),
      answerInteraction: vi.fn().mockResolvedValue(undefined),
      updateQueue: vi.fn().mockResolvedValue({ revision: 1, paused: false, submissionIds: [] }),
    };

    const service = new SessionService(fileData, resourceData, composers);
    await service.open('c1', source);
    const model = service.session('c1');

    // Daemon emits message.created before turn.started, then command + anchored approval + second command + unanchored question + assistant_text.
    pushEvents?.(
      [
        {
          seq: 16,
          turnId: 't2',
          turnSeq: 1,
          itemId: '',
          final: false,
          createdAt: '2026-12-15T15:02:01.260Z',
          firstSeq: 16,
          firstAt: '2026-12-15T15:02:01.260Z',
          type: 'message.created',
          payload: {
            messageId: 'm-t2',
            turnId: 't2',
            role: 'user',
            submissionId: 's-t2',
            text: '当前文件夹有什么目录呢',
            attachments: [],
            steered: false,
            createdAt: '2026-12-15T15:02:01.260Z',
          },
        },
        {
          seq: 17,
          turnId: 't2',
          turnSeq: 2,
          itemId: '',
          final: false,
          createdAt: '2026-12-15T15:02:01.261Z',
          firstSeq: 17,
          firstAt: '2026-12-15T15:02:01.261Z',
          type: 'turn.started',
          payload: {
            turnId: 't2',
            index: 2,
            status: 'running',
            startedAt: '2026-12-15T15:02:01.261Z',
          },
        },
        {
          seq: 20,
          turnId: 't2',
          turnSeq: 3,
          itemId: 'cmd-1',
          final: false,
          createdAt: '2026-12-15T15:02:04.500Z',
          firstSeq: 20,
          firstAt: '2026-12-15T15:02:04.500Z',
          type: 'item.started',
          payload: {
            itemId: 'cmd-1',
            kind: 'command',
            status: 'in_progress',
            command: 'ls -la',
          },
        },
        {
          seq: 22,
          turnId: 't2',
          turnSeq: 4,
          itemId: 'cmd-1',
          final: false,
          createdAt: '2026-12-15T15:02:04.547Z',
          firstSeq: 22,
          firstAt: '2026-12-15T15:02:04.547Z',
          type: 'interaction.requested',
          payload: {
            interactionId: 'int-1',
            turnId: 't2',
            itemId: 'cmd-1',
            kind: 'approval',
            status: 'pending',
            detached: false,
            request: {
              tool: 'ls -la',
              command: 'ls -la',
              cwd: '',
              paths: [],
              reason: '',
              input: {},
            },
            createdAt: '2026-12-15T15:02:04.547Z',
          },
        },
        {
          seq: 23,
          turnId: 't2',
          turnSeq: 5,
          itemId: 'cmd-1',
          final: false,
          createdAt: '2026-12-15T15:02:06.907Z',
          firstSeq: 23,
          firstAt: '2026-12-15T15:02:06.907Z',
          type: 'interaction.resolved',
          payload: {
            interactionId: 'int-1',
            turnId: 't2',
            itemId: 'cmd-1',
            kind: 'approval',
            status: 'approved',
            detached: false,
            request: {
              tool: 'ls -la',
              command: 'ls -la',
              cwd: '',
              paths: [],
              reason: '',
              input: {},
            },
            createdAt: '2026-12-15T15:02:04.547Z',
            resolvedAt: '2026-12-15T15:02:06.907Z',
          },
        },
        {
          seq: 25,
          turnId: 't2',
          turnSeq: 6,
          itemId: 'cmd-1',
          final: true,
          createdAt: '2026-12-15T15:02:06.939Z',
          firstSeq: 20,
          firstAt: '2026-12-15T15:02:04.500Z',
          type: 'item.completed',
          payload: {
            itemId: 'cmd-1',
            kind: 'command',
            status: 'completed',
            command: 'ls -la',
            output: 'total 0',
          },
        },
        {
          seq: 26,
          turnId: 't2',
          turnSeq: 7,
          itemId: 'cmd-2',
          final: true,
          createdAt: '2026-12-15T15:02:07.100Z',
          firstSeq: 26,
          firstAt: '2026-12-15T15:02:07.100Z',
          type: 'item.completed',
          payload: {
            itemId: 'cmd-2',
            kind: 'command',
            status: 'completed',
            command: 'pwd',
            output: '/workspace',
          },
        },
        {
          seq: 27,
          turnId: 't2',
          turnSeq: 8,
          itemId: '',
          final: false,
          createdAt: '2026-12-15T15:02:07.500Z',
          firstSeq: 27,
          firstAt: '2026-12-15T15:02:07.500Z',
          type: 'interaction.resolved',
          payload: {
            interactionId: 'int-q1',
            turnId: 't2',
            kind: 'question',
            status: 'answered',
            detached: false,
            request: {
              questions: [
                {
                  id: 'q1',
                  header: 'Confirm',
                  text: 'Continue?',
                  options: [],
                  multiSelect: false,
                  allowOther: false,
                  secret: false,
                },
              ],
            },
            answer: { status: 'answered', answers: { q1: ['Yes'] } },
            createdAt: '2026-12-15T15:02:07.500Z',
            resolvedAt: '2026-12-15T15:02:08.000Z',
          },
        },
        {
          seq: 28,
          turnId: 't2',
          turnSeq: 9,
          itemId: 'a-t2',
          final: true,
          createdAt: '2026-12-15T15:02:09.152Z',
          firstSeq: 28,
          firstAt: '2026-12-15T15:02:09.152Z',
          type: 'item.completed',
          payload: {
            itemId: 'a-t2',
            kind: 'assistant_text',
            status: 'completed',
            text: '当前文件夹 workspace 是空的。',
          },
        },
        {
          seq: 29,
          turnId: 't2',
          turnSeq: 10,
          itemId: '',
          final: true,
          createdAt: '2026-12-15T15:02:09.200Z',
          firstSeq: 29,
          firstAt: '2026-12-15T15:02:09.200Z',
          type: 'turn.completed',
          payload: {
            turnId: 't2',
            index: 2,
            status: 'completed',
            startedAt: '2026-12-15T15:02:01.261Z',
            completedAt: '2026-12-15T15:02:09.200Z',
          },
        },
      ],
      29,
    );

    const turn2Entries = (model?.timelineEntries ?? []).filter((entry) => entry.turnId === 't2');
    expect(turn2Entries.map((entry) => `${entry.kind}:${entry.id}`)).toEqual([
      'user_message:msg:m-t2',
      'work_group:work:t2:cmd-1',
      'interaction:interaction:int-1',
      'work_group:work:t2:cmd-2',
      'interaction:interaction:int-q1',
      'assistant_text:item:a-t2',
    ]);

    service.destroy('c1');
    service.dispose();
  });
});
