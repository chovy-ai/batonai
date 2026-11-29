import { getService } from '@batonai/bedrock/di';
import {
  type AgentSession,
  type AgentSessionListPush,
  type AgentSessionListSnapshot,
  IAgentSessionDataService,
} from '@batonai/data-service';
import { IDaemonStreamService } from '@batonai/infra';
import { ISessionBaseService } from '@batonai/session-base';
import { expect, it, vi } from 'vitest';
import { createHarness, instant } from '../../test-support/agent-fixture.test';

const row: AgentSession = {
  agentSessionId: 'chat',
  agentId: 'agent-1',
  title: 'Review',
  archived: false,
  lastMessagePreview: '',
  listSeq: 1,
  createdAt: instant,
  updatedAt: instant,
  provider: 'codex',
  cwd: '/workspace',
  settings: { model: '', reasoningEffort: '', serviceTier: '', permissionMode: 'default' },
  lastSeq: 0,
  pendingInteractions: 0,
  source: 'chat',
};
const settle = async () => {
  for (let n = 0; n < 12; n++) {
    await Promise.resolve();
  }
};
it('retains only user chats and supports archived lists', async () => {
  const h = createHarness();
  try {
    const data = getService(h.container, IAgentSessionDataService);
    vi.spyOn(data, 'listSessions').mockImplementation(async (_id, archived) => ({
      sessions: [
        { ...row, agentSessionId: archived ? 'archived' : 'chat', archived },
        { ...row, agentSessionId: 'worker', source: 'delegation', archived },
      ],
      listSeq: 1,
    }));
    const hold = h.feature.openChats('agent-1');
    await settle();
    expect(h.feature.chats('agent-1').ids).toEqual(['chat']);
    h.feature.showArchivedChats('agent-1', true);
    expect(h.feature.chats('agent-1').ids).toEqual(['archived']);
    hold.dispose();
  } finally {
    h.container.dispose();
  }
});
it('keeps first input when creation fails, then sends through the shared session', async () => {
  const h = createHarness();
  try {
    const data = getService(h.container, IAgentSessionDataService),
      sessions = getService(h.container, ISessionBaseService);
    const hold = h.feature.openNewChat('agent-1');
    sessions.setComposerText('agent-chat-new:agent-1', 'Please review');
    const create = vi
      .spyOn(data, 'createSession')
      .mockRejectedValueOnce(new Error('create failed'))
      .mockResolvedValue(row);
    await expect(h.feature.startChat('agent-1', '/workspace')).resolves.toBeUndefined();
    expect(sessions.composer('agent-chat-new:agent-1').text).toBe('Please review');
    expect(h.feature.newChat('agent-1').error).toBe('create failed');
    vi.spyOn(data, 'getSnapshot').mockResolvedValue({
      session: row,
      turns: [],
      hasOlderTurns: false,
      lastSeq: 0,
      queue: { revision: 0, paused: false, submissionIds: [] },
      submissions: [],
    });
    const submit = vi.spyOn(data, 'submit').mockImplementation(async (_agent, _id, item) => ({
      submission: { submissionId: 'send', status: 'queued', item, createdAt: instant },
      queue: { revision: 1, paused: false, submissionIds: ['send'] },
    }));
    await expect(h.feature.startChat('agent-1', '/workspace')).resolves.toBe('chat');
    await settle();
    expect(create).toHaveBeenCalledTimes(2);
    expect(submit).toHaveBeenCalledWith(
      'agent-1',
      'chat',
      expect.objectContaining({ text: 'Please review' }),
      expect.any(String),
    );
    expect(sessions.composer('agent-chat-new:agent-1').text).toBe('');
    hold.dispose();
  } finally {
    h.container.dispose();
  }
});
it('waits for list subscription before reading a snapshot', async () => {
  const h = createHarness();
  try {
    const data = getService(h.container, IAgentSessionDataService);
    let ready!: (value: boolean) => void;
    vi.spyOn(data, 'subscribeSessions').mockReturnValue({
      ready: new Promise((resolve) => {
        ready = resolve;
      }),
      dispose() {},
    });
    const read = vi.spyOn(data, 'listSessions');
    const hold = h.feature.openChats('agent-1');
    await settle();
    expect(read).not.toHaveBeenCalled();
    ready(true);
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    hold.dispose();
  } finally {
    h.dispose();
  }
});
it('removes sessions missing from a reconnect snapshot', async () => {
  const h = createHarness();
  try {
    const data = getService(h.container, IAgentSessionDataService);
    let resync!: () => Promise<void>;
    vi.spyOn(getService(h.container, IDaemonStreamService), 'onResync').mockImplementation((fn) => {
      resync = () => fn(new AbortController().signal);
      return { dispose() {} };
    });
    const read = vi.spyOn(data, 'listSessions').mockImplementation(async (_id, archived) => ({
      sessions: archived ? [] : [row],
      listSeq: 1,
    }));
    const hold = h.feature.openChats('agent-1');
    await settle();
    expect(h.feature.chats('agent-1').ids).toEqual(['chat']);
    read.mockResolvedValue({ sessions: [], listSeq: 2 });
    await resync();
    expect(h.feature.chats('agent-1').ids).toEqual([]);
    hold.dispose();
  } finally {
    h.dispose();
  }
});
it('does not resurrect a deleted session from an in-flight snapshot', async () => {
  const h = createHarness();
  try {
    const data = getService(h.container, IAgentSessionDataService);
    let receive!: (push: AgentSessionListPush) => void;
    vi.spyOn(data, 'subscribeSessions').mockImplementation((fn) => {
      receive = fn;
      return { ready: Promise.resolve(true), dispose() {} };
    });
    let resolve!: (value: AgentSessionListSnapshot) => void;
    vi.spyOn(data, 'listSessions').mockImplementation(async (_id, archived) =>
      archived
        ? { sessions: [], listSeq: 1 }
        : await new Promise((done) => {
            resolve = done;
          }),
    );
    const hold = h.feature.openChats('agent-1');
    await settle();
    receive({
      type: 'agent_session.deleted',
      agentId: 'agent-1',
      agentSessionId: 'chat',
      listSeq: 2,
    });
    resolve({ sessions: [row], listSeq: 1 });
    await settle();
    expect(h.feature.chats('agent-1').ids).toEqual([]);
    hold.dispose();
  } finally {
    h.dispose();
  }
});
it('ignores an old read failure after a newer snapshot succeeds', async () => {
  const h = createHarness();
  try {
    const data = getService(h.container, IAgentSessionDataService);
    let reject!: (error: Error) => void;
    const read = vi.spyOn(data, 'listSessions').mockImplementation(async (_id, archived) =>
      archived
        ? { sessions: [], listSeq: 1 }
        : await new Promise((_done, fail) => {
            reject = fail;
          }),
    );
    const hold = h.feature.openChats('agent-1');
    await settle();
    read.mockResolvedValue({ sessions: [], listSeq: 2 });
    const second = h.feature.openChats('agent-1');
    await settle();
    expect(h.feature.chats('agent-1').status).toBe('ready');
    reject(new Error('stale failure'));
    await settle();
    expect(h.feature.chats('agent-1').status).toBe('ready');
    expect(h.feature.chats('agent-1').error).toBeUndefined();
    second.dispose();
    hold.dispose();
  } finally {
    h.dispose();
  }
});
