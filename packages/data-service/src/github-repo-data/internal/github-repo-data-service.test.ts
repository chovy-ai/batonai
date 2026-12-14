import type { IDaemonTransportService } from '@batonai/infra';
import {
  GetGitHubRepoDataSchema,
  GitHubRepoService,
  ListGitHubRepoLabelsDataSchema,
  ResolveLocalGitHubRepoDataSchema,
} from '@batonai/proto/daemon/v1/github';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import { GithubRepoDataError } from '../contract/github-repo-data.interface';
import { GithubRepoDataService } from './github-repo-data-service';

it('resolves local repos, reads repo metadata, and lists labels', async () => {
  const resolveLocalGitHubRepo = vi.fn(async () =>
    create(ResolveLocalGitHubRepoDataSchema, {
      resolution: {
        path: '/work/batonai',
        gitRoot: '/work/batonai',
        currentBranch: 'main',
        primary: { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' },
        candidates: [
          {
            remoteName: 'origin',
            remoteUrl: 'git@github.com:chovy-ai/batonai.git',
            repo: { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' },
          },
        ],
      },
    }),
  );
  const getGitHubRepo = vi.fn(async () =>
    create(GetGitHubRepoDataSchema, {
      repo: {
        host: 'github.com',
        owner: 'chovy-ai',
        repo: 'batonai',
        fullName: 'chovy-ai/batonai',
        nativeRef: 'R_kgDO1',
        defaultBranch: 'main',
        isPrivate: true,
        isArchived: false,
        htmlUrl: 'https://github.com/chovy-ai/batonai',
        permissions: { admin: false, maintain: true, push: true, triage: true, pull: true },
      },
    }),
  );
  const listGitHubRepoLabels = vi.fn(async () =>
    create(ListGitHubRepoLabelsDataSchema, {
      labels: [{ name: 'bug', color: 'd73a4a', description: 'Something is not working' }],
      pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 1 },
    }),
  );
  const createClient = vi.fn(async () => ({
    resolveLocalGitHubRepo,
    getGitHubRepo,
    listGitHubRepoLabels,
  }));
  const transport: IDaemonTransportService = {
    _serviceBrand: undefined,
    createClient: createClient as unknown as IDaemonTransportService['createClient'],
    issueStreamTicket: async () => 'unused',
    start: async () => {},
    resourceUrl: () => '',
    readResource: async () => new Blob(),
    upload: async () => undefined,
  };
  const service = new GithubRepoDataService(transport);
  const repoRef = { host: 'github.com', owner: 'chovy-ai', repo: 'batonai' };
  try {
    await expect(service.resolveLocal('/work/batonai')).resolves.toMatchObject({
      gitRoot: '/work/batonai',
      primary: repoRef,
      candidates: [{ remoteName: 'origin', repo: repoRef }],
    });
    await expect(service.get(repoRef)).resolves.toMatchObject({
      fullName: 'chovy-ai/batonai',
      defaultBranch: 'main',
      permissions: { push: true, maintain: true },
    });
    await expect(service.listLabels(repoRef, { page: 1, perPage: 50 })).resolves.toEqual({
      labels: [{ name: 'bug', color: 'd73a4a', description: 'Something is not working' }],
      pageInfo: { nextPage: 0, endCursor: '', hasNextPage: false, totalCount: 1 },
    });
    expect(createClient).toHaveBeenCalledWith(GitHubRepoService);
    expect(getGitHubRepo).toHaveBeenCalledWith(
      { repo: repoRef, accountLogin: '' },
      expect.any(Object),
    );

    resolveLocalGitHubRepo.mockResolvedValueOnce(create(ResolveLocalGitHubRepoDataSchema, {}));
    await expect(service.resolveLocal('/missing')).rejects.toBeInstanceOf(GithubRepoDataError);
  } finally {
    service.dispose();
  }
});
