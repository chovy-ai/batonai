import type { IAppStorageService } from '@batonai/infra';
import { expect, it } from 'vitest';
import type { ListDisplay } from '../agent-presentation-data.interface';
import { AgentPresentationDataService } from './agent-presentation-data-service';

it('stores each list separately and excludes transient search text', () => {
  const state = new Map<string, string>();
  const storage: IAppStorageService = {
    _serviceBrand: undefined,
    read: (key) => state.get(key) ?? null,
    write: (key, value) => {
      state.set(key, value);
    },
    remove: (key) => {
      state.delete(key);
    },
  };
  const data = new AgentPresentationDataService(storage);
  try {
    const display: ListDisplay['agents'] = {
      scope: 'archived',
      sort: { field: 'name', direction: 'asc' },
      columns: ['model'],
      filters: { providers: ['codex'], statuses: ['available'] },
    };
    const withQuery = { ...display, query: 'transient' };
    data.writeListDisplay('agents', withQuery);
    expect(data.readListDisplay('agents')).toEqual(display);
    expect(data.readListDisplay('skills')).toBeUndefined();
    expect(state.get('agent-list-display:v1:agents')).not.toContain('transient');
  } finally {
    data.dispose();
  }
});
