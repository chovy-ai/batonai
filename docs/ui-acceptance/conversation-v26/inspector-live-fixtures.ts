import type { SideTab } from '@batonai/data-service';
import { observable, runInAction } from 'mobx';
import { InstantiationService, ServiceRegistry } from '../../../packages/bedrock/src/di';
import { IAgentConversationService } from '../../../packages/features/agent-conversation/src/agent-conversation/agent-conversation.interface';
import { noop } from './stream-fixtures';

/** Real panel components receive deterministic service resources; tab navigation remains live. */
export function inspectorContainer(variant: string) {
  const cwd = '/a/new-multica';
  const fileTab: SideTab = { key: 'file:tokens.css', kind: 'file', path: 'tokens.css', root: cwd };
  const layout = observable({
    open: true,
    expanded: false,
    active: variant === 'preview-file' ? fileTab.key : 'workspace',
    tabs: variant === 'preview-file' ? [fileTab] : ([] as SideTab[]),
  });
  const directory =
    variant === 'files-error'
      ? { status: 'error', error: { message: 'Workspace is currently unavailable' } }
      : variant === 'files-loading'
        ? { status: 'loading' }
        : {
            status: 'ready',
            value: {
              path: '.',
              truncated: false,
              entries:
                variant === 'files-empty'
                  ? []
                  : [
                      { name: 'packages', path: 'packages', kind: 'directory' },
                      { name: 'tokens.css', path: 'tokens.css', kind: 'file' },
                      { name: 'design.md', path: 'design.md', kind: 'file' },
                    ],
            },
          };
  const workspace = {
    directories: new Map([
      ['.', directory],
      [
        'packages',
        {
          status: 'ready',
          value: {
            path: 'packages',
            truncated: false,
            entries: [{ name: 'ui', path: 'packages/ui', kind: 'directory' }],
          },
        },
      ],
    ]),
    files: new Map([
      [
        'tokens.css',
        {
          status: 'ready',
          value: {
            kind: 'text',
            path: 'tokens.css',
            text: ':root {\n  --baton-ring-shadow-width: calc(1px * 0.125);\n}',
          },
        },
      ],
      [
        'design.md',
        {
          status: 'ready',
          value: {
            kind: 'text',
            path: 'design.md',
            text: '# Conversation UI\n\nShared controls and semantic tokens.',
          },
        },
      ],
    ]),
  };
  const service = {
    list: { summaries: new Map([['stream', { cwd }]]) },
    conversation: () => ({ summary: { cwd } }),
    sideLayout: () => layout,
    sideLayoutError: () => undefined,
    workspace: () => workspace,
    resources: () => ({ entries: [], changes: new Map() }),
    activateSideTab: (_id: string, tab: SideTab) =>
      runInAction(() => {
        if (!layout.tabs.some((entry) => entry.key === tab.key)) {
          layout.tabs.push(tab);
        }
        layout.active = tab.key;
      }),
    closeSideTab: (_id: string, key: string) =>
      runInAction(() => {
        layout.tabs = layout.tabs.filter((tab) => tab.key !== key);
        layout.active = 'workspace';
      }),
    setSideExpanded: (_id: string, expanded: boolean) =>
      runInAction(() => {
        layout.expanded = expanded;
      }),
    browseWorkspace: noop,
    previewWorkspaceFile: noop,
    chooseSidePreview: noop,
  };
  return new InstantiationService(
    new ServiceRegistry().registerInstance(
      IAgentConversationService,
      service as unknown as IAgentConversationService,
    ),
  );
}
