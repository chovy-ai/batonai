import type { WorkspaceLookupResult } from '@batonai/data-service';
import type {
  IConversationModel,
  IItemModel,
} from '../agent-conversation/agent-conversation.interface';
import { conversationCoreMessages } from './i18n';
import { workspaceLink } from './workspace-link';

const maxHints = 8;
const maxCharacters = 2_000_000;
const citedResource = /`([^`\r\n]+)`|\]\((?:<([^>\r\n]+)>|([^\s)]+))\)/gu;
const toolArgument = /"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"'`;|&<>]+)/gu;

const workspaceLookupKeys: Record<
  Extract<WorkspaceLookupResult, { problem: string }>['problem'],
  (typeof conversationCoreMessages.keys)[number]
> = {
  missing: 'workspaceLookupMissing',
  denied: 'workspaceLookupDenied',
  ambiguous: 'workspaceLookupAmbiguous',
  incomplete: 'workspaceLookupIncomplete',
};

export function workspaceLookupMessage(
  problem: Extract<WorkspaceLookupResult, { problem: string }>['problem'],
): string {
  return conversationCoreMessages.t(workspaceLookupKeys[problem]);
}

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
