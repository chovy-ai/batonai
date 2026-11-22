import type { WorkspaceLookupResult } from '@batonai/data-service';
import type {
  IConversationModel,
  IItemModel,
} from '../agent-conversation/agent-conversation.interface';
import { workspaceLink } from './workspace-link';

const maxHints = 8;
const maxCharacters = 2_000_000;
const citedResource = /`([^`\r\n]+)`|\]\((?:<([^>\r\n]+)>|([^\s)]+))\)/gu;
const toolArgument = /"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"'`;|&<>]+)/gu;

export const workspaceLookupMessage: Record<
  Extract<WorkspaceLookupResult, { problem: string }>['problem'],
  string
> = {
  missing: '找不到此文件。请确认文件仍然存在，或从会话资源中打开。',
  denied: '无法访问此文件。请从会话资源中选择文件或所在文件夹。',
  ambiguous: '找到多个文件位置。请使用完整路径，或从会话资源中打开。',
  incomplete: '无法确定文件位置。请使用完整路径，或从会话资源中打开。',
};

export function workspaceLinkHints(
  model: IConversationModel | undefined,
  cwd: string,
  path: string,
) {
  if (!model) {
    return { values: [], incomplete: false };
  }
  const hints = new Set<string>();
  let remaining = maxCharacters;
  const suffix = `/${path}`;
  const record = (value: string, absoluteOnly: boolean) => {
    if ((!absoluteOnly || /^(?:file:\/\/|\/)/i.test(value)) && value.includes('/')) {
      try {
        const target = workspaceLink(value, cwd);
        if (target.kind === 'file' && target.path.endsWith(suffix)) {
          hints.add(target.path);
        }
      } catch {
        // Ordinary text and paths that escape the root are not candidates.
      }
    }
  };
  const collect = (text: string, pattern: RegExp, absoluteOnly = false) => {
    remaining -= text.length;
    if (remaining < 0 || hints.size > maxHints) {
      return;
    }
    if (absoluteOnly) {
      record(text, true);
    }
    for (const match of text.matchAll(pattern)) {
      record(match[1] ?? match[2] ?? match[3] ?? '', absoluteOnly);
      if (hints.size > maxHints) {
        break;
      }
    }
  };
  for (const { message } of model.messages.values()) {
    collect(message.text, citedResource);
  }
  for (const item of model.items.values()) {
    if (item.kind === 'assistant_text') {
      collect(item.text, citedResource);
    }
    for (const input of toolReferences(item)) {
      collect(input, toolArgument, true);
    }
    for (const change of item.data.changes ?? []) {
      if (change.path.length <= 4096) {
        record(change.path, false);
      }
    }
  }
  return {
    values: [...hints].slice(0, maxHints),
    incomplete: model.hasOlderTurns || remaining < 0 || hints.size > maxHints,
  };
}

function* toolReferences(item: IItemModel): Iterable<string> {
  if (item.data.command) {
    yield item.data.command;
  }
  const input = item.data.input;
  if (input && typeof input === 'object') {
    for (const value of Object.values(input)) {
      if (typeof value === 'string') {
        yield value;
      }
    }
  }
}
