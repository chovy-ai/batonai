import { QueueSchema } from '@batonai/proto/daemon/v1/agent-conversation';
import { create } from '@bufbuild/protobuf';
import { expect, it } from 'vitest';
import { submitItemSchema } from './agent-event-schema';
import { decodeJson, parse } from './daemon-response';
import { encodeItem, mapQueue } from './session-input-mapper';
import type { SubmitItem } from './session-types';

it('keeps mentioned target IDs across submission encoding and queue decoding', () => {
  const item: SubmitItem = {
    text: '@Reviewer check this',
    files: [],
    paths: [],
    mentions: [{ kind: 'agent', id: 'reviewer-id', name: 'Reviewer' }],
    permissionMode: 'auto',
  };
  expect(parse(submitItemSchema, decodeJson(encodeItem(item)))).toEqual(item);
});

it('keeps hidden system submission IDs available for full queue reordering', () => {
  const queue = mapQueue(
    create(QueueSchema, {
      revision: 5n,
      paused: true,
      submissionIds: ['user-one', 'wake', 'user-two'],
      hiddenCount: 1,
    }),
  );
  expect(queue.submissionIds).toEqual(['user-one', 'wake', 'user-two']);
  expect(queue.hiddenCount).toBe(1);
  expect(queue.paused).toBe(true);
});
