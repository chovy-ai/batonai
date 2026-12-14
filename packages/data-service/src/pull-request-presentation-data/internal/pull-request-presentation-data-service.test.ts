import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from '@batonai/infra';
import { expect, it } from 'vitest';
import { IPullRequestPresentationDataService } from '../contract/pull-request-presentation-data.interface';
import { PullRequestPresentationDataService } from './pull-request-presentation-data-service';

it('reads, saves, and validates pull-request presentation preferences', () => {
  const values = new Map<string, string>();
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IAppStorageService, {
        _serviceBrand: undefined,
        read: (key) => values.get(key) ?? null,
        write: (key, value) => {
          values.set(key, value);
        },
        remove: (key) => {
          values.delete(key);
        },
      })
      .register(IPullRequestPresentationDataService, PullRequestPresentationDataService),
  );
  try {
    const service = getService(container, IPullRequestPresentationDataService);
    const defaults = service.readListPreferences();
    expect(defaults.state).toBe('open');
    expect(defaults.sort).toBe('ready');

    const updated = {
      ...defaults,
      state: 'merged' as const,
      involvement: 'reviewing' as const,
      draft: 'only' as const,
      sort: 'blocked' as const,
      author: 'octocat',
      labels: ['bug'],
    };
    service.saveListPreferences(updated);
    expect(service.readListPreferences()).toEqual(updated);

    expect(service.readSavedViews()).toEqual([]);
    const savedViews = [{ id: 'v1', name: 'PRs Requesting My Review', preferences: updated }];
    service.saveSavedViews(savedViews);
    expect(service.readSavedViews()).toEqual(savedViews);

    const prKey = 'github.com/chovy-ai/batonai#42';
    expect(service.readPendingReview(prKey).pendingComments).toEqual([]);
    const pending = {
      event: 'request_changes' as const,
      reviewBody: 'Needs tests',
      commentBody: 'WIP',
      pendingComments: [
        {
          id: 'c1',
          path: 'src/index.ts',
          line: 12,
          side: 'RIGHT' as const,
          body: 'Handle edge case',
          createdAt: '2026-12-12T00:00:00.000Z',
        },
      ],
    };
    service.savePendingReview(prKey, pending);
    expect(service.readPendingReview(prKey)).toEqual(pending);
    service.clearPendingReview(prKey);
    expect(service.readPendingReview(prKey).pendingComments).toEqual([]);

    expect(service.readViewedFiles(prKey)).toBeUndefined();
    service.saveViewedFiles(prKey, { headSha: 'abc123', paths: ['src/index.ts'] });
    expect(service.readViewedFiles(prKey)).toEqual({ headSha: 'abc123', paths: ['src/index.ts'] });

    const layout = service.readLayout();
    expect(layout.diffViewMode).toBe('unified');
    expect(layout.commentFilter).toEqual({ showBots: false, showResolved: false });
    service.saveLayout({
      ...layout,
      diffViewMode: 'split',
      hideTestFiles: true,
      commentFilter: { showBots: true, showResolved: false },
    });
    expect(service.readLayout().diffViewMode).toBe('split');
    expect(service.readLayout().hideTestFiles).toBe(true);
    expect(service.readLayout().commentFilter).toEqual({ showBots: true, showResolved: false });

    values.set(
      'pull-request-layout:v1',
      JSON.stringify({ ...layout, commentFilter: 'unresolved' }),
    );
    expect(service.readLayout().commentFilter).toEqual({ showBots: false, showResolved: false });

    values.set('pull-request-layout:v1', JSON.stringify({ detailWidth: -5 }));
    expect(() => service.readLayout()).toThrow();
  } finally {
    container.dispose();
  }
});
