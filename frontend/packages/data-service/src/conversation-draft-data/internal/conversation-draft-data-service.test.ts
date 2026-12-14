import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import { IConversationDraftDataService } from '../contract/conversation-draft-data.interface';
import { ConversationDraftDataService } from './conversation-draft-data-service';

it('keeps the editor intact if staging fails and restores an admitted record independently', () => {
  const contents = new Map<string, string>();
  const write = vi.fn((key: string, value: string) => {
    contents.set(key, value);
  });
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IAppStorageService, {
        _serviceBrand: undefined,
        read: (key) => contents.get(key) ?? null,
        write,
        remove: (key) => contents.delete(key),
      })
      .register(IConversationDraftDataService, ConversationDraftDataService),
  );
  try {
    const service = getService(container, IConversationDraftDataService);
    const item = { text: 'First line\nSecond line', attachments: [] };
    const editor = { ...item, quote: 'Reference', dirty: { reasoningEffort: 'high' } };
    const submission = { requestId: 'request-01', item, submitOnly: true };
    service.saveEditor('conversation', editor);
    write.mockImplementationOnce(() => {
      throw new Error('local disk is full');
    });
    expect(() => service.stage('conversation', submission, true)).toThrow('local disk is full');
    expect(service.read('conversation')).toEqual({ editor, pending: [] });
    service.stage('conversation', submission, true);
    expect(service.read('conversation')).toEqual({ pending: [submission] });
    service.saveEditor('conversation', { ...editor, text: 'Next draft' });
    service.acknowledge('conversation', submission.requestId);
    expect(service.read('conversation')).toEqual({
      editor: { ...editor, text: 'Next draft' },
      pending: [],
    });
    const queueEditor = {
      ...item,
      text: '',
      dirty: {},
      queueEdit: {
        submissionId: 'waiting',
        revision: 7,
        original: editor,
        originalSettings: {
          model: 'original',
          reasoningEffort: '',
          speed: '',
          permissionMode: 'default' as const,
        },
        permissionMode: null,
        saved: true,
      },
    };
    service.saveEditor('conversation', queueEditor);
    expect(service.read('conversation').editor).toEqual(queueEditor);
  } finally {
    container.dispose();
  }
});

it('retains mentioned target IDs in durable retry submissions', () => {
  const records = new Map<string, string>();
  const service = new ConversationDraftDataService({
    _serviceBrand: undefined,
    read: (key) => records.get(key) ?? null,
    write: (key, value) => {
      records.set(key, value);
    },
    remove: (key) => {
      records.delete(key);
    },
  });
  const item = {
    text: '@Reviewer',
    attachments: [],
    mentions: [{ kind: 'agent' as const, id: 'reviewer-id', name: 'Reviewer' }],
  };
  service.stage('conversation', { requestId: 'retry', item, submitOnly: true }, false);
  expect(service.readOutbox('conversation')[0]?.item.mentions).toEqual(item.mentions);
  service.dispose();
});

it('drops a stored draft in an older shape instead of failing', () => {
  const contents = new Map<string, string>([
    ['conversation-input:v1:old', '{"editor":{"text":"hi","files":[],"dirty":{}},"pending":[]}'],
    ['conversation-input:v1:broken', '{'],
  ]);
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IAppStorageService, {
        _serviceBrand: undefined,
        read: (key) => contents.get(key) ?? null,
        write: (key, value) => contents.set(key, value),
        remove: (key) => contents.delete(key),
      })
      .register(IConversationDraftDataService, ConversationDraftDataService),
  );
  try {
    const service = getService(container, IConversationDraftDataService);
    expect(service.read('old')).toEqual({ pending: [] });
    expect(service.read('broken')).toEqual({ pending: [] });
    expect(contents.size).toBe(0);
  } finally {
    container.dispose();
  }
});
