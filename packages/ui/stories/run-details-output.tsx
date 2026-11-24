import {
  CodeBlock,
  Collapsible,
  ConversationToolDetails,
  ConversationToolGroup,
  RunStatus,
  type RunStatusValue,
} from '@batonai/ui/components';
import { Settings } from '@batonai/ui/icons';
import { useState } from 'react';
import { type Attempt, runStatuses } from './run-details-status';

const checkCommand = 'pnpm --filter @batonai/ui typecheck\npnpm --filter @batonai/ui test';
const buildCommand = 'pnpm --filter @batonai/ui build:storybook';
const buildOutput = '已生成 12 个静态文件和预览清单。';
const listArtifactsCommand = `find packages/ui/out/storybook -type f \\( -name '*.html' -o -name '*.js' -o -name '*.css' \\) -print | sort`;
const artifactLog = [
  'assets/catalog-layout.js',
  'assets/catalog-navigation.js',
  'assets/catalog.css',
  'assets/conversation-transcript.js',
  'assets/desktop-layout.js',
  'assets/message-composer.js',
  'assets/preview-runtime.js',
  'assets/run-details.js',
  'assets/tokens.css',
  'iframe.html',
  'index.html',
  'sb-preview/runtime.js',
]
  .map((path) => `packages/ui/out/storybook/${path}`)
  .join('\n');
const uploadStarted = '正在上传预览清单…';
const publishOutput: Partial<Record<RunStatusValue, string>> = {
  running: uploadStarted,
  completed: `${uploadStarted}\n预览环境已更新。`,
  failed: `${uploadStarted}\n${runStatuses.failed.detail}\n预览环境未更新。`,
  interrupted: `${uploadStarted}\n已停止上传，构建产物仍可用。`,
};
const publishError = 'publish-preview: HTTP 403 Forbidden (missing preview:deploy permission)';

export function RunDetailsOutput({
  attempt,
  defaultOpen = false,
  showArtifactLog = false,
}: {
  attempt: Attempt;
  defaultOpen?: boolean;
  showArtifactLog?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { status, stage } = attempt;
  if (!stage) {
    return null;
  }

  const buildReady = stage !== 'build';
  const publishedOutput = stage === 'publish' ? publishOutput[status] : undefined;
  const label = status === 'failed' ? '查看详情' : status === 'completed' ? '查看结果' : '运行步骤';

  return (
    <ConversationToolGroup label={label} open={open} onOpenChange={setOpen}>
      <ConversationToolDetails
        title="检查构建环境"
        command={checkCommand}
        output={buildReady ? '类型检查与单元测试通过。' : undefined}
        summary={buildReady ? undefined : <RunStatus status={status} />}
      />
      {buildReady && (
        <ConversationToolDetails title="构建预览产物" command={buildCommand} output={buildOutput} />
      )}
      {showArtifactLog && (
        <div className="min-w-0 [&_pre]:max-h-48 [&_pre]:overflow-y-auto [&_pre]:overscroll-contain">
          <ConversationToolDetails
            title="校验预览产物"
            command={listArtifactsCommand}
            output={artifactLog}
          />
        </div>
      )}
      {publishedOutput && (
        <Collapsible
          title="发布到预览环境"
          icon={<Settings />}
          summary={status === 'completed' ? undefined : <RunStatus status={status} />}
          appearance="log-entry"
        >
          <div className="grid min-w-0 gap-1.5">
            <CodeBlock code={publishedOutput} title="stdout" appearance="log" />
            {status === 'failed' && (
              <CodeBlock code={publishError} title="stderr" appearance="log" />
            )}
          </div>
        </Collapsible>
      )}
    </ConversationToolGroup>
  );
}
