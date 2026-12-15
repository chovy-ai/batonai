import type { ICloudStreamService, ICloudTransportService } from '@batonai/infra';
import { describe, expect, it, vi } from 'vitest';
import type { ICloudSandboxDataService } from '../../cloud-sandbox-data';
import type { ConversationPush } from '../contract/agent-conversation-data.interface';
import {
  compactCloudConversation,
  createCloudConversation,
  getCloudConversation,
  listCloudConversations,
  saveCloudProviderPermission,
  subscribeCloudConversation,
} from './cloud-agent-conversation-adapter';
import { mapCloudEvent } from './cloud-agent-conversation-mapper';

const wire = {
  sandboxId: 'sandbox_id',
  lastSeq: 'last_seq',
  createdAt: 'created_at',
  submissionId: 'submission_id',
  turnId: 'turn_id',
  itemId: 'item_id',
  conversationId: 'conversation_id',
  payloadJson: 'payload_json',
  reasoningEffort: 'reasoning_effort',
  permissionMode: 'permission_mode',
} as const;

describe('cloud agent conversation adapter', () => {
  it('lists conversations without projects and creates with default sandbox cwd', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        conversations: [
          {
            id: 'c1',
            provider: 'claude',
            title: 'Hello',
            cwd: '/home/node/batonai/workspaces',
            [wire.lastSeq]: 3,
            [wire.createdAt]: '2026-12-15T00:00:00Z',
          },
        ],
      })
      .mockResolvedValueOnce({
        conversation: {
          id: 'c2',
          provider: 'claude',
          title: '',
          cwd: '/home/node/batonai/workspaces',
          [wire.lastSeq]: 0,
          [wire.createdAt]: '2026-12-15T00:01:00Z',
        },
      })
      .mockResolvedValueOnce({
        [wire.submissionId]: 'sub-1',
        [wire.turnId]: 'turn-1',
        queued: false,
      });

    const cloud: ICloudTransportService = {
      _serviceBrand: undefined,
      configured: true,
      authenticated: true,
      serverUrl: 'http://101.33.221.22',
      authToken: 'tok',
      request,
      put: vi.fn(),
    };
    const stream: ICloudStreamService = {
      _serviceBrand: undefined,
      status: 'connected',
      onDidChangeStatus: vi.fn(),
      start: vi.fn(),
      subscribe: vi.fn(() => ({ dispose: vi.fn() })),
      onReconnect: vi.fn(() => ({ dispose: vi.fn() })),
      dispose: vi.fn(),
    };
    const sandbox = {
      configured: true,
      ensureSandbox: vi.fn().mockResolvedValue({ id: 'sb-1' }),
    } as unknown as ICloudSandboxDataService;

    const deps = { cloud, stream, sandbox };
    const snap = await listCloudConversations(deps);
    expect(snap.projects).toEqual([]);
    expect(snap.conversations).toHaveLength(1);
    expect(snap.conversations[0]?.conversationId).toBe('c1');

    const created = await createCloudConversation(deps, {
      provider: 'claude',
      cwd: '',
      settings: { model: '', reasoningEffort: '', speed: '', permissionMode: 'default' },
      input: { text: 'Hi agent', attachments: [] },
    });
    expect(created.conversationId).toBe('c2');
    expect(created.status).toBe('running');
    expect(request).toHaveBeenNthCalledWith(2, 'POST', '/v1/conversations', {
      [wire.sandboxId]: 'sb-1',
      provider: 'claude',
      cwd: '/home/node/batonai/workspaces',
      model: '',
      [wire.reasoningEffort]: '',
      speed: '',
      [wire.permissionMode]: 'default',
    });
  });

  it('maps delta and hint pushes from cloud stream', async () => {
    let onFrame: ((msg: unknown) => void) | undefined;
    const request = vi.fn().mockResolvedValue({
      events: [
        {
          [wire.conversationId]: 'c1',
          seq: 2,
          [wire.turnId]: 't1',
          [wire.itemId]: 'i1',
          type: 'item.started',
          [wire.payloadJson]: JSON.stringify({
            item: { id: 'i1', kind: 'assistant_text', status: 'in_progress', text: '' },
          }),
          [wire.createdAt]: '2026-12-15T00:00:00Z',
        },
      ],
    });
    const cloud: ICloudTransportService = {
      _serviceBrand: undefined,
      configured: true,
      authenticated: true,
      serverUrl: 'http://101.33.221.22',
      authToken: 'tok',
      request,
      put: vi.fn(),
    };
    const stream: ICloudStreamService = {
      _serviceBrand: undefined,
      status: 'connected',
      onDidChangeStatus: vi.fn(),
      start: vi.fn(),
      subscribe: vi.fn((cb) => {
        onFrame = cb;
        return { dispose: vi.fn() };
      }),
      onReconnect: vi.fn(() => ({ dispose: vi.fn() })),
      dispose: vi.fn(),
    };
    const sandbox = { configured: true } as unknown as ICloudSandboxDataService;

    const deps = { cloud, stream, sandbox };
    const pushes: ConversationPush[] = [];
    const sub = subscribeCloudConversation(deps, 'c1', (push) => pushes.push(push));

    onFrame?.({
      type: 'delta',
      delta: {
        [wire.conversationId]: 'c1',
        [wire.itemId]: 'i1',
        op: 'append',
        field: 'text',
        content: 'Hello',
      },
    });
    expect(pushes).toHaveLength(1);
    const first = pushes[0];
    expect(first?.type).toBe('conversation.events');
    if (first?.type === 'conversation.events') {
      expect(first.events?.[0]?.type).toBe('item.delta');
    }

    onFrame?.({ type: 'hint', hint: { [wire.conversationId]: 'c1', seq: 2 } });
    await vi.waitFor(() => expect(pushes).toHaveLength(2));
    sub.dispose();
  });

  it('maps turn.completed failure payload with turn_status and nested failure object', () => {
    const turnStatusKey = 'turn_status';
    const ev = mapCloudEvent({
      [wire.conversationId]: 'c1',
      seq: 8,
      [wire.turnId]: 't1',
      [wire.itemId]: '',
      type: 'turn.completed',
      [wire.payloadJson]: JSON.stringify({
        [turnStatusKey]: 'failed',
        failure: { code: 202010, msg: 'Not logged in' },
      }),
      [wire.createdAt]: '2026-12-15T00:00:00Z',
    });
    expect(ev?.type).toBe('turn.completed');
    if (ev?.type === 'turn.completed') {
      expect(ev.payload.status).toBe('failed');
      expect(ev.payload.reason).toEqual({ code: 202010, msg: 'Not logged in' });
    }
  });

  it('updates both provider default and active conversation permission_mode', async () => {
    const request = vi.fn().mockResolvedValue({});
    const deps = {
      cloud: {
        _serviceBrand: undefined,
        configured: true,
        authenticated: true,
        serverUrl: 'http://101.33.221.22',
        authToken: 'tok',
        request,
        put: vi.fn(),
      } as ICloudTransportService,
      stream: {} as ICloudStreamService,
      sandbox: {} as ICloudSandboxDataService,
    };

    await saveCloudProviderPermission(deps, 'antigravity', 'full_access', 'conv-1');
    expect(request).toHaveBeenNthCalledWith(1, 'PUT', '/v1/conversation-permissions/antigravity', {
      [wire.permissionMode]: 'full_access',
    });
    expect(request).toHaveBeenNthCalledWith(2, 'PATCH', '/v1/conversations/conv-1', {
      [wire.permissionMode]: 'full_access',
    });
  });

  it('preserves approval request details when interaction.resolved omits request payload', async () => {
    const interactionIdKey = 'interaction_id';
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        conversation: {
          id: 'c1',
          provider: 'antigravity',
          title: 'Perm test',
          cwd: '/home/node/batonai/workspaces',
          [wire.lastSeq]: 3,
          [wire.createdAt]: '2026-12-15T00:00:00Z',
        },
      })
      .mockResolvedValueOnce({ turns: [{ id: 't1', seq: 1, status: 'completed' }] })
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({
        events: [
          {
            [wire.conversationId]: 'c1',
            seq: 2,
            [wire.turnId]: 't1',
            [wire.itemId]: 'item-1',
            type: 'interaction.requested',
            [wire.payloadJson]: JSON.stringify({
              interaction: {
                [interactionIdKey]: 'int-1',
                kind: 'approval',
                status: 'pending',
                [wire.itemId]: 'item-1',
                approval: { tool: 'pwd', command: 'pwd', cwd: '', paths: [], reason: '' },
              },
            }),
            [wire.createdAt]: '2026-12-15T00:00:01Z',
          },
          {
            [wire.conversationId]: 'c1',
            seq: 3,
            [wire.turnId]: 't1',
            [wire.itemId]: '',
            type: 'interaction.resolved',
            [wire.payloadJson]: JSON.stringify({
              [interactionIdKey]: 'int-1',
              status: 'approved',
            }),
            [wire.createdAt]: '2026-12-15T00:00:02Z',
          },
        ],
      });

    const deps = {
      cloud: {
        _serviceBrand: undefined,
        configured: true,
        authenticated: true,
        serverUrl: 'http://101.33.221.22',
        authToken: 'tok',
        request,
        put: vi.fn(),
      } as ICloudTransportService,
      stream: {} as ICloudStreamService,
      sandbox: {} as ICloudSandboxDataService,
    };

    const snap = await getCloudConversation(deps, 'c1');
    const resolved = snap.turns[0]?.interactions[0];
    expect(resolved?.status).toBe('approved');
    expect(resolved?.kind).toBe('approval');
    expect(resolved?.request).toMatchObject({ tool: 'pwd', command: 'pwd' });
  });

  it('triggers cloud compaction via POST /messages with compact flag', async () => {
    const request = vi.fn().mockResolvedValue({ [wire.turnId]: 'turn-compact-1' });
    const deps = {
      cloud: {
        _serviceBrand: undefined,
        configured: true,
        authenticated: true,
        serverUrl: 'http://101.33.221.22',
        authToken: 'tok',
        request,
        put: vi.fn(),
      } as ICloudTransportService,
      stream: {} as ICloudStreamService,
      sandbox: {} as ICloudSandboxDataService,
    };

    const turnId = await compactCloudConversation(deps, 'conv-9');
    expect(turnId).toBe('turn-compact-1');
    expect(request).toHaveBeenCalledWith('POST', '/v1/conversations/conv-9/messages', {
      text: '/compact',
      compact: true,
    });
  });
});
