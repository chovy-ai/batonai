// Independent module fixtures occupy the source's declared artboard coordinates.
// They do not reposition screenshots or alter the composed production page.
import { i18n } from '@batonai/ui';
import { TooltipProvider } from '@batonai/ui/components';
import { createRoot } from 'react-dom/client';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { IssueSubIssuesSection } from '../../../packages/features/task-board/src/views/detail/issue-sub-issues-section';
import { IssueCommentItem } from '../../../packages/features/task-board/src/views/shared/issue-comment-item';
import { IssueExecutionStream } from '../../../packages/features/task-board/src/views/shared/issue-execution-stream';
import { fixture, prepare } from './fixtures';
import '@batonai/ui/styles.css';

const params = new URLSearchParams(location.search);
const scene = params.get('module') ?? 'subissues';
document.documentElement.dataset.theme = params.get('theme') ?? 'light';
i18n.setLocale('en-US');
await prepare('detail');
const hold = fixture.service.openIssue('BAT-142');
await fixture.service.refreshIssueDetail('BAT-142');
const detail = fixture.service.issueDetail('BAT-142');
if (!detail?.issue) {
  throw new Error('Missing module fixture');
}
window.addEventListener('pagehide', () => hold.dispose(), { once: true });
const noop = () => {};
const modules = {
  subissues: {
    top: 208,
    node: (
      <IssueSubIssuesSection
        parentIssue={detail.issue}
        subIssues={detail.subIssues}
        statuses={fixture.service.board.statuses}
        agents={fixture.service.board.agents}
        onOpenIssue={noop}
        onCreateSubIssue={noop}
        onToggleStatus={noop}
      />
    ),
  },
  comment: {
    top: 412,
    node: (
      <IssueCommentItem
        comment={detail.orderedComments[0]}
        agents={fixture.service.board.agents}
        onResolve={noop}
        onDelete={noop}
      />
    ),
  },
  reply: {
    top: 506,
    node: (
      <IssueExecutionStream
        issueId="BAT-142"
        tasks={detail.tasks}
        activeTask={detail.activeTask}
        latestTask={detail.latestTask}
        agents={fixture.service.board.agents}
        hasAgentAssignee
        runningAction={false}
        onRun={noop}
        onRerun={noop}
        onStop={noop}
      />
    ),
  },
};
const selected = modules[scene as keyof typeof modules];
if (!selected) {
  throw new Error(`Unknown module ${scene}`);
}
const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing module preview root');
}
createRoot(root).render(
  <InstantiationContext instantiationService={fixture.container}>
    <TooltipProvider>
      <div className="task-board-surface h-screen w-screen bg-card">
        <div
          data-module={scene}
          style={{ position: 'absolute', left: 340, top: selected.top, width: 720 }}
        >
          {selected.node}
        </div>
      </div>
    </TooltipProvider>
  </InstantiationContext>,
);
