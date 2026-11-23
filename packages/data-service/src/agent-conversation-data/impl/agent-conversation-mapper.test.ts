import { readFileSync } from 'node:fs';
import {
  GetConversationResponseSchema,
  ListConversationsResponseSchema,
  ListEventsResponseSchema,
  ListTurnsResponseSchema,
} from '@batonai/proto/daemon/v1/agent-conversation';
import { fromJsonString } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { decodeJson, parse, required, sequence } from '../../common/daemon-response';
import {
  encodeAnswer,
  encodeItem,
  mapEvent,
  mapSnapshot,
  mapSummary,
  mapTurnContent,
} from './agent-conversation-mapper';
import {
  answerSchema,
  approvalSchema,
  conversationPush,
  listPush,
  parseEventPayload,
  questionSchema,
  submitItemSchema,
} from './agent-conversation-schema';

function sample(name: string): string {
  return readFileSync(
    new URL(`../../../../../samples/agent-conversation/${name}.json`, import.meta.url),
    'utf8',
  );
}

it('decodes Go push and Connect fixtures into the same conversation resources', () => {
  const pushedList = parse(listPush, decodeJson(sample('conversation-summaries')));
  const listed = required(
    fromJsonString(ListConversationsResponseSchema, sample('list-conversations-response')).data,
  );
  expect(mapSummary(listed.conversations[0])).toMatchObject({
    pinned: true,
    lastTurnSentAt: '2026-11-21T10:00:00Z',
    completion: { turnId: 't3', seq: 10 },
    readCompletionSeq: 10,
  });
  expect(pushedList).toEqual({
    type: 'conversation.summaries',
    listSeq: sequence(listed.listSeq),
    conversations: listed.conversations.map(mapSummary),
  });
  expect(parse(listPush, decodeJson(sample('conversation-deleted')))).toEqual({
    type: 'conversation.deleted',
    listSeq: 13,
    conversationId: 'c1',
  });

  const pushed = parse(conversationPush, decodeJson(sample('conversation-events')));
  const events = required(
    fromJsonString(ListEventsResponseSchema, sample('list-events-response')).data,
  );
  expect(pushed.events).toStrictEqual(events.events.map(mapEvent));
  expect(parse(conversationPush, decodeJson(sample('conversation-events-overflow')))).toEqual({
    type: 'conversation.events',
    conversationId: 'c1',
    toSeq: pushed.toSeq,
  });
  const snapshot = mapSnapshot(
    fromJsonString(GetConversationResponseSchema, sample('get-conversation-response')).data,
  );
  const turns = required(
    fromJsonString(ListTurnsResponseSchema, sample('list-turns-response')).data,
  );
  expect(snapshot.turns).toStrictEqual(turns.turns.map(mapTurnContent));
  expect(snapshot.turns[0]?.events).toEqual(
    pushed.events?.filter(({ turnId, final }) => turnId === 't3' && final),
  );
  expect(snapshot.turns[0]?.messages).toEqual(
    pushed.events?.flatMap((event) => (event.type === 'message.created' ? [event.payload] : [])),
  );
  expect(snapshot.turns[0]?.interactions).toEqual(
    pushed.events?.flatMap((event) =>
      event.type === 'interaction.requested' || event.type === 'interaction.resolved'
        ? [event.payload]
        : [],
    ),
  );
});

it('preserves provider-owned keys and encodes settings, files and answers with wire field names', () => {
  const approval = parse(approvalSchema, decodeJson(sample('request-approval')));
  expect(approval.input).toEqual(decodeJson('{"keep_this_key":true}'));
  expect(parse(questionSchema, decodeJson(sample('request-question'))).questions[0]).toMatchObject({
    id: 'q_key',
    allowOther: true,
    multiSelect: false,
  });
  const answer = parse(answerSchema, decodeJson(sample('answer')));
  expect(decodeJson(encodeAnswer({ ...answer, status: 'answered' }))).toEqual(
    decodeJson(sample('answer')),
  );
  const pushed = parse(conversationPush, decodeJson(sample('conversation-events')));
  expect(pushed.events?.find((event) => event.type === 'item.started')?.payload).toMatchObject({
    input: decodeJson('{"keep_this_key":42}'),
  });
  expect(pushed.events?.find((event) => event.type === 'item.completed')?.payload).toMatchObject({
    result: decodeJson('{"keep_result_key":42}'),
  });
  expect(
    decodeJson(
      encodeItem({
        text: 'files',
        reasoningEffort: null,
        serviceTier: 'default',
        permissionMode: 'auto',
        files: [{ fileId: 'f1', name: 'image.png', mimeType: 'image/png', size: 10 }],
        paths: [{ path: '/repo', kind: 'directory' }],
      }),
    ),
  ).toEqual(
    decodeJson(
      '{"text":"files","reasoning_effort":null,"service_tier":"default","permission_mode":"auto","files":[{"file_id":"f1","name":"image.png","mime_type":"image/png","size":10}],"paths":[{"path":"/repo","kind":"directory"}]}',
    ),
  );
});

it('maps delegation summaries, wake messages and delegation items', () => {
  const listed = required(
    fromJsonString(
      ListConversationsResponseSchema,
      sample('list-conversations-response')
        .replace('"parent_conversation_id": ""', '"parent_conversation_id": "parent"')
        .replace('"running_delegations": 0', '"running_delegations": 2'),
    ).data,
  );
  const summary = mapSummary(listed.conversations[0]);
  expect(summary).toMatchObject({ parentConversationId: 'parent', runningDelegations: 2 });
  const pushed = parse(
    listPush,
    decodeJson(
      sample('conversation-summaries').replace(
        '"queue_count"',
        '"parent_conversation_id":"parent","running_delegations":2,"queue_count"',
      ),
    ),
  );
  expect(pushed.type === 'conversation.summaries' && pushed.conversations[0]).toMatchObject({
    parentConversationId: 'parent',
    runningDelegations: 2,
  });
  expect(
    mapSummary(
      fromJsonString(ListConversationsResponseSchema, sample('list-conversations-response')).data
        ?.conversations[0],
    ),
  ).not.toHaveProperty('runningDelegations');

  const turns = required(
    fromJsonString(
      ListTurnsResponseSchema,
      sample('list-turns-response').replace('"kind": ""', '"kind": "delegation"'),
    ).data,
  );
  const messages = turns.turns.map(mapTurnContent)[0]?.messages;
  expect(messages?.[0]?.kind).toBe('delegation');
  expect(messages?.[1]).not.toHaveProperty('kind');

  expect(
    parseEventPayload(
      'item.started',
      decodeJson(
        '{"item_id":"d1","kind":"delegation","status":"in_progress","text":"补齐单测","session_id":"s2","owner":{"kind":"agentconversation","id":"child"},"provider":"codex"}',
      ),
    ).payload,
  ).toEqual({
    itemId: 'd1',
    kind: 'delegation',
    status: 'in_progress',
    text: '补齐单测',
    sessionId: 's2',
    owner: { kind: 'agentconversation', id: 'child' },
    provider: 'codex',
  });
  expect(
    parse(
      submitItemSchema,
      decodeJson(
        '{"text":"子任务「补齐单测」已完成","files":[],"paths":[],"kind":"delegation","child_conversation_id":"child"}',
      ),
    ),
  ).toEqual({
    text: '子任务「补齐单测」已完成',
    files: [],
    paths: [],
    kind: 'delegation',
    childConversationId: 'child',
  });
});

it('fails unknown event types and malformed JSON', () => {
  const fixture = sample('conversation-events');
  expect(() =>
    parse(conversationPush, decodeJson(fixture.replace('item.started', 'item.unknown'))),
  ).toThrow('Invalid daemon');
  expect(() => decodeJson('{')).toThrow('Invalid daemon');
});
