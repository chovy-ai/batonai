// Isolated component fixtures use design sample data; they are never loaded by the app.
import { i18n } from '@batonai/ui';
import {
  ExecutionHistogram,
  ExecutionLogEntry,
  ExecutionLogPanel,
  PullRequestPanel,
  TooltipProvider,
} from '@batonai/ui/components';
import { ClaudeLogo, TaskCircleCheck } from '@batonai/ui/icons';
import { createRoot } from 'react-dom/client';
import '@batonai/ui/styles.css';

const theme = new URLSearchParams(location.search).get('theme') ?? 'light';
document.documentElement.dataset.theme = theme;
i18n.setLocale('en-US');
const values = [10, 14, 12, 18, 9, 15, 22, 16, 11, 20, 25, 17, 13, 19, 24, 15, 21, 14, 18, 28];
const samples = values.map((value, index) => ({
  id: String(index),
  value,
  label: `Step ${index + 1}`,
  success: [3, 6, 10, 14, 16].includes(index),
  active: index === 19,
}));
const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing component preview root');
}
createRoot(root).render(
  <TooltipProvider>
    <div className="task-board-surface h-screen w-screen bg-sidebar">
      <div style={{ position: 'absolute', left: 1132, top: 472, width: 284 }}>
        <PullRequestPanel
          title="Pull requests"
          emptyLabel="No linked pull request data"
          items={[
            {
              id: '64',
              number: 64,
              title: 'Consolidate project module…',
              href: 'https://github.com/chovy-ai/batonai/pull/64',
              added: 64,
              removed: 14,
              checks: 'passed',
              checksLabel: 'Checks passed',
            },
          ]}
        />
      </div>
      <div style={{ position: 'absolute', left: 1132, top: 578, width: 284 }}>
        <ExecutionLogPanel
          title="Execution log"
          activeCount={1}
          summary="3 runs · $0.42"
          active={
            <ExecutionLogEntry
              selected
              icon={<ClaudeLogo size={14} />}
              title="Comment trigger"
              meta="Run #3 · Claude Sonnet 4.6"
              trailing={<span className="text-link">1m 24s</span>}
            />
          }
          totals={[
            { label: 'Spent', value: '$0.42' },
            { label: 'Tokens', value: '48k' },
            { label: 'Time', value: '4m 36s' },
          ]}
          chart={<ExecutionHistogram label="Execution costs" samples={samples} maximum={34} />}
        >
          <ExecutionLogEntry
            icon={<TaskCircleCheck size={14} className="text-success-foreground" />}
            title="Assign trigger"
            meta="Run #2 · Succeeded · 3m 12s"
            trailing={<span className="text-muted-foreground">$0.18</span>}
          />
        </ExecutionLogPanel>
      </div>
    </div>
  </TooltipProvider>,
);
