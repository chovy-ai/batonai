import type { IAppStorageService } from '@batonai/infra';
import { expect, it, vi } from 'vitest';
import type { AgentDraft } from '../agent-draft-data.interface';
import { AgentDraftDataService } from './agent-draft-data-service';

it('round-trips a draft and leaves the previous value readable when a write fails', () => {
  const state = new Map<string, string>();
  const storage: IAppStorageService = {
    _serviceBrand: undefined,
    read: (key) => state.get(key) ?? null,
    write: vi.fn((key, value) => {
      state.set(key, value);
    }),
    remove: (key) => {
      state.delete(key);
    },
  };
  const data = new AgentDraftDataService(storage);
  const draft: AgentDraft = {
    step: 2,
    provider: 'claude',
    input: { name: '评审', conversationStarters: [{ label: '开始', prompt: '评审变更' }] },
    skillIds: ['skill-1'],
    disabledSkillIds: ['skill-1'],
    disabledRuntimeSkills: ['review'],
  };
  try {
    data.writeDraft('tab-1', draft);
    expect(data.readDraft('tab-1')).toEqual(draft);
    vi.mocked(storage.write).mockImplementationOnce(() => {
      throw new Error('disk');
    });
    expect(() => data.writeDraft('tab-1', { ...draft, provider: 'codex' })).toThrow('disk');
    expect(data.readDraft('tab-1')).toEqual(draft);
    data.deleteDraft('tab-1');
    expect(data.readDraft('tab-1')).toBeUndefined();
  } finally {
    data.dispose();
  }
});
