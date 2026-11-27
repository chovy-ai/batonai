import {
  FileText,
  Folder,
  Link,
  Search,
  Shapes,
  Sparkle,
  Terminal,
  Wrench,
} from '@batonai/ui/icons';
import type { IItemModel } from '../../agent-conversation/agent-conversation.interface';
import type { conversationMessages } from '../i18n';
import { reasoningPreview, toolInputText, toolTarget } from './tool-presentation';

const toolLabelKeys = new Map<
  IItemModel['kind'],
  | 'toolCommand'
  | 'toolFileChange'
  | 'toolCall'
  | 'toolImage'
  | 'toolCompaction'
  | 'toolBackgroundTask'
  | 'toolError'
  | 'toolReasoning'
>([
  ['command', 'toolCommand'],
  ['file_change', 'toolFileChange'],
  ['tool_call', 'toolCall'],
  ['image', 'toolImage'],
  ['compaction', 'toolCompaction'],
  ['background_task', 'toolBackgroundTask'],
  ['error', 'toolError'],
  ['reasoning', 'toolReasoning'],
]);

export function resolveToolIcon(kind: IItemModel['kind'], tool?: string, server?: string) {
  if (kind === 'reasoning') {
    return <Sparkle />;
  }
  if (kind === 'command') {
    return <Terminal />;
  }
  if (kind === 'tool_call') {
    if (server) {
      return <Shapes />;
    }
    if (/read/i.test(tool ?? '')) {
      return <FileText />;
    }
    if (/grep|search/i.test(tool ?? '')) {
      return <Search />;
    }
    if (/glob|list/i.test(tool ?? '')) {
      return <Folder />;
    }
    if (/fetch/i.test(tool ?? '')) {
      return <Link />;
    }
    return <Wrench />;
  }
  return undefined;
}

export function statusLabel(item: IItemModel, t: typeof conversationMessages.t) {
  if (item.status === 'in_progress') {
    return item.kind === 'reasoning' ? undefined : t('statusRunning');
  }
  if (item.status === 'failed') {
    return item.data.exitCode === undefined
      ? t('statusFailed')
      : t('toolExit', { code: item.data.exitCode });
  }
  if (item.status === 'declined') {
    return t('toolDeclined');
  }
  if (item.status === 'cancelled') {
    return t('toolCancelled');
  }
  return undefined;
}
export function toolTitle(item: IItemModel, t: typeof conversationMessages.t) {
  if (item.kind === 'reasoning') {
    return t(item.status === 'in_progress' ? 'thinking' : 'thought');
  }
  const { data } = item;
  if (data.server) {
    return data.tool || t('toolCall');
  }
  if (/grep|search/i.test(data.tool ?? '')) {
    return t('toolSearch');
  }
  if (/fetch/i.test(data.tool ?? '')) {
    return t('toolFetch');
  }
  return data.tool || t(toolLabelKeys.get(item.kind) ?? 'workProcess');
}

export function toolDetail(item: IItemModel) {
  if (item.kind === 'command' && item.data.cwd) {
    return (
      <code className="rounded-sm bg-code-header px-1.5 py-0.5 text-stream-badge font-semibold">
        {item.data.cwd.startsWith('/')
          ? item.data.cwd.split('/').filter(Boolean).at(-1)
          : item.data.cwd}
      </code>
    );
  }
  if (item.data.server && item.text) {
    return <span className="font-sans text-stream-detail">{item.text}</span>;
  }
  if (item.kind === 'reasoning') {
    return reasoningPreview(item.text);
  }
  const target = toolTarget(item);
  if (!target) {
    return undefined;
  }
  const search = /grep|search/i.test(item.data.tool ?? '');
  const path = search ? toolInputText(item.data.input, 'path') : undefined;
  return (
    <span className="font-mono text-stream-detail">
      {search ? (
        <>
          <code className="rounded-sm bg-code-header px-1">{target}</code>
          {path && ` in ${path}`}
        </>
      ) : /fetch/i.test(item.data.tool ?? '') ? (
        <span className="text-link">{target.replace(/^https?:\/\//, '')}</span>
      ) : (
        target
      )}
    </span>
  );
}
