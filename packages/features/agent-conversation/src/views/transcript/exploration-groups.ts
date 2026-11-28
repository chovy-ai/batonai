import type { IItemModel } from '../../agent-conversation/agent-conversation.interface';
import { toolInputText } from './tool-presentation';

export interface ExplorationGroup {
  readonly ids: [string, ...string[]];
  readonly files: number;
  readonly searches: number;
  readonly durationMs?: number;
}

function explorationKind(item: IItemModel | undefined) {
  if (item?.kind !== 'tool_call' || item.status !== 'completed' || item.data.server) {
    return;
  }
  const name = item.data.tool?.split('.').at(-1) ?? '';
  if (/^(?:read|read_file)$/i.test(name)) {
    return 'file';
  }
  if (/^(?:grep|glob|search|list|list_dir|list_files)$/i.test(name)) {
    return 'search';
  }
}

/** Group only consecutive completed, local read/search tools; writes, errors and MCP calls stay explicit. */
export function explorationGroups(
  ids: readonly string[],
  items: ReadonlyMap<string, IItemModel>,
): ExplorationGroup[] {
  const groups: ExplorationGroup[] = [];
  let pending: string[] = [];
  const flush = () => {
    const [first, ...rest] = pending;
    if (first === undefined) {
      return;
    }
    const paths = new Set<string>();
    let searches = 0,
      total = 0,
      completeDuration = true;
    for (const id of pending) {
      const item = items.get(id);
      if (explorationKind(item) === 'file') {
        paths.add(toolInputText(item?.data.input, 'file_path', 'path') ?? id);
      } else {
        searches++;
      }
      const duration = item?.data.durationMs ?? item?.data.elapsedMs;
      if (duration === undefined || !Number.isFinite(duration) || duration < 0) {
        completeDuration = false;
      } else {
        total += duration;
      }
    }
    groups.push({
      ids: [first, ...rest],
      files: paths.size,
      searches,
      durationMs: completeDuration ? total : undefined,
    });
    pending = [];
  };
  for (const id of ids) {
    if (explorationKind(items.get(id))) {
      pending.push(id);
    } else {
      flush();
      groups.push({ ids: [id], files: 0, searches: 0 });
    }
  }
  flush();
  return groups;
}
