import { CodeReviewView, parseCodeReviewFiles } from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const sampleFiles = parseCodeReviewFiles([
  {
    path: 'packages/features/pull-request/src/index.ts',
    status: 'added',
    additions: 4,
    deletions: 0,
    patch:
      '@@ -0,0 +1,4 @@\n+export {\n+  IPullRequestService,\n+  type IPullRequestModel,\n+} from "./pull-request/pull-request.interface";',
  },
  {
    path: 'apps/desktop/src/renderer/services.ts',
    status: 'modified',
    additions: 2,
    deletions: 1,
    patch:
      '@@ -46,3 +46,4 @@\n   const withConversation = configureConversationFeature(withConversationList);\n-  const withShell = withConversation.register(IShellService, ShellService);\n+  const withPullRequest = configurePullRequestFeature(withConversation);\n+  const withShell = withPullRequest.register(IShellService, ShellService);',
  },
]);

const meta = {
  title: 'CodeReview/CodeReviewView',
  component: CodeReviewView,
  args: {
    files: sampleFiles,
    diffStyle: 'unified',
    wrapLines: false,
    disableWorkerPool: true,
  },
  decorators: [
    (Story) => (
      <div className="flex h-[480px] w-full flex-col border border-border bg-background">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CodeReviewView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Unified: Story = {};

export const Split: Story = {
  args: {
    diffStyle: 'split',
  },
};
