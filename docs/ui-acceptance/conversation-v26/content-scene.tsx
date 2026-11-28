import {
  CodeBlock,
  ConversationCompactionDivider,
  ConversationFileChangeEntry,
  ConversationMarkdown,
  ConversationMessage,
  ConversationNotice,
  ConversationSelection,
  ConversationToolDetails,
  ConversationToolGroup,
  ConversationToolProvider,
  ConversationToolTarget,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { FileText, Folder, Layers, Link, Search, Shapes } from '@batonai/ui/icons';
import { BackgroundToolsScene } from './background-tools-scene';
import { code, markdown, patch } from './content-fixtures';
import { renderContentNavigation } from './content-navigation-scene';
import { renderDelegation } from './delegation-scene';
import { noop } from './stream-fixtures';

const tools = [
  { title: 'Read', target: 'packages/ui/src/tokens.css', metric: 'L1–120', icon: <FileText /> },
  { title: 'Search', target: 'ring-shadow-divider', metric: '14 matches', icon: <Search /> },
  {
    title: 'Glob',
    target: 'packages/ui/src/components/**/*.stories.tsx',
    metric: '26 files',
    icon: <Folder />,
  },
  {
    title: 'Fetch',
    target: 'connectrpc.com/docs/go/error-handling',
    metric: '280ms',
    icon: <Link />,
  },
];
export function ContentScene({ variant }: { variant: string }) {
  return (
    <main
      data-slot="content-scene"
      className="baton-conversation"
      style={{ width: 650, margin: 40, background: 'var(--baton-surface-canvas)' }}
    >
      {renderContent(variant)}
    </main>
  );
}
function renderContent(variant: string) {
  const navigation = renderContentNavigation(variant);
  if (navigation) {
    return navigation;
  }
  if (variant === 'background-tools') {
    return <BackgroundToolsScene />;
  }
  if (variant === 'tools') {
    return (
      <ConversationWorkTimeline className="gap-1.5">
        {tools.map((t) => (
          <ConversationToolDetails
            key={t.title}
            title={t.title}
            detail={
              <ConversationToolTarget
                target={t.target}
                query={t.title === 'Search'}
                context={t.title === 'Search' ? 'in packages/ui/src' : undefined}
              />
            }
            summary={t.metric}
            icon={t.icon}
          />
        ))}
      </ConversationWorkTimeline>
    );
  }
  if (variant === 'explore') {
    return (
      <ConversationWorkTimeline>
        <ConversationToolGroup
          label="Explored 6 files, 3 searches"
          detail="Auto-grouped consecutive reads"
          summary="1.6s"
          icon={<Layers />}
          open={false}
        >
          <span />
        </ConversationToolGroup>
      </ConversationWorkTimeline>
    );
  }
  if (variant === 'mcp') {
    return (
      <ConversationWorkTimeline>
        <ConversationToolDetails
          title="pull_request_read"
          titlePrefix={<ConversationToolProvider name="github" />}
          detail={<span className="font-sans text-[12.5px]">#82 · pixel-align main GUI</span>}
          monospaceTitle
          icon={<Shapes />}
          summary="310ms"
          open
          input={'{ "owner": "chovy-ai", "repo": "batonai", "pullNumber": 82 }'}
          output={
            '"state": "MERGED",\n"title": "feat(ui): pixel-align main conversation GUI",\n"changedFiles": 19,  "additions": 612,  "deletions": 194,\n"checks": "all_passed"'
          }
          resultFooter="MCP server: github  ·  Completed in 310ms"
        />
      </ConversationWorkTimeline>
    );
  }
  if (variant === 'file') {
    return (
      <ConversationWorkTimeline>
        <ConversationFileChangeEntry
          files={[
            {
              path: 'conversation-tool-entry.tsx',
              kind: 'update',
              stats: { additions: 28, deletions: 9 },
              diff: patch,
            },
          ]}
          onOpenFile={noop}
        />
      </ConversationWorkTimeline>
    );
  }
  if (variant === 'file-empty') {
    return (
      <ConversationWorkTimeline>
        <ConversationFileChangeEntry
          files={[
            { path: 'assets/icon-512.png', kind: 'update', evidence: 'Observed · Unconfirmed' },
          ]}
          onOpenFile={noop}
        />
      </ConversationWorkTimeline>
    );
  }
  if (variant === 'markdown') {
    return (
      <ConversationSelection onQuote={noop} onSide={noop}>
        <ConversationMessage label="Assistant reply">
          <ConversationMarkdown text={markdown} onOpenResource={noop} />
        </ConversationMessage>
      </ConversationSelection>
    );
  }
  if (variant === 'code') {
    return (
      <CodeBlock
        code={code}
        language="typescript"
        title="packages/ui/src/components/code-block/code-block.tsx"
        startLine={92}
        highlightLine={93}
        appearance="frameless"
      />
    );
  }
  if (variant.startsWith('delegation-')) {
    return renderDelegation(variant);
  }
  if (variant === 'notice-running') {
    return <ConversationCompactionDivider inProgress label="Compacting conversation context…" />;
  }
  if (variant === 'notice-done') {
    return (
      <ConversationCompactionDivider label="Compacted conversation context · 84k tokens freed" />
    );
  }
  return (
    <ConversationNotice
      text={'Subtask "Verify Storybook contrast" completed'}
      actionLabel="View"
      onAction={noop}
    />
  );
}
