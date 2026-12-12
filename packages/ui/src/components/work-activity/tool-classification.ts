import {
  Bot,
  Brain,
  Code2,
  Eye,
  Globe,
  Hammer,
  Image as ImageIcon,
  ListChecks,
  ListTodo,
  type LucideIcon,
  Search,
  SquarePen,
  Terminal,
  Wrench,
} from '../../icons';

export type ToolCategory =
  | 'read'
  | 'edit'
  | 'search'
  | 'web'
  | 'terminal'
  | 'mcp'
  | 'todo'
  | 'subagent'
  | 'code'
  | 'image'
  | 'reasoning'
  | 'other';

export interface ClassifiableWorkItem {
  readonly kind?: string;
  readonly tool?: string;
  readonly server?: string;
}

const READ_TOOLS = new Set([
  'read',
  'read_file',
  'readfile',
  'view',
  'view_file',
  'cat',
  'open_file',
  'get_file',
]);

const EDIT_TOOLS = new Set([
  'edit',
  'edit_file',
  'write',
  'write_file',
  'multiedit',
  'multi_edit',
  'patch',
  'apply_patch',
  'str_replace',
  'replace_file_content',
  'notebookedit',
]);

const SEARCH_TOOLS = new Set([
  'grep',
  'glob',
  'find',
  'search',
  'ripgrep',
  'rg',
  'list_dir',
  'ls',
  'find_by_name',
  'grep_search',
]);

const WEB_TOOLS = new Set([
  'websearch',
  'webfetch',
  'web_search',
  'web_fetch',
  'search_web',
  'fetch',
  'fetch_url',
  'browse',
]);

const TERMINAL_TOOLS = new Set([
  'bash',
  'shell',
  'exec',
  'terminal',
  'command',
  'run_command',
  'execute',
  'sh',
]);

const SUBAGENT_TOOLS = new Set([
  'agent',
  'task',
  'subagent',
  'delegate',
  'invoke_subagent',
  'spawn_agent',
]);

const CODE_TOOLS = new Set(['code', 'repl', 'python', 'eval', 'notebook', 'code_interpreter']);

const TODO_TOOLS = new Set(['todowrite', 'todo_write', 'todo_list', 'todolist', 'todo']);

function normalizeToolName(tool?: string): string {
  if (!tool) {
    return '';
  }
  const trimmed = tool.trim().toLowerCase();
  const colonIdx = trimmed.lastIndexOf(':');
  return colonIdx >= 0 ? trimmed.slice(colonIdx + 1) : trimmed;
}

export function classifyWorkItem(item: ClassifiableWorkItem): ToolCategory {
  if (item.kind === 'reasoning') {
    return 'reasoning';
  }
  if (item.kind === 'image') {
    return 'image';
  }
  if (item.kind === 'command') {
    return 'terminal';
  }
  if (item.kind === 'file_change') {
    return 'edit';
  }
  if (item.server && item.server.trim().length > 0) {
    return 'mcp';
  }
  const name = normalizeToolName(item.tool);
  if (TODO_TOOLS.has(name)) {
    return 'todo';
  }
  if (READ_TOOLS.has(name)) {
    return 'read';
  }
  if (EDIT_TOOLS.has(name)) {
    return 'edit';
  }
  if (SEARCH_TOOLS.has(name)) {
    return 'search';
  }
  if (WEB_TOOLS.has(name)) {
    return 'web';
  }
  if (TERMINAL_TOOLS.has(name)) {
    return 'terminal';
  }
  if (SUBAGENT_TOOLS.has(name)) {
    return 'subagent';
  }
  if (CODE_TOOLS.has(name)) {
    return 'code';
  }
  return 'other';
}

const CATEGORY_ICONS: Readonly<Record<ToolCategory, LucideIcon>> = {
  read: Eye,
  edit: SquarePen,
  search: Search,
  web: Globe,
  terminal: Terminal,
  mcp: Hammer,
  todo: ListTodo,
  subagent: Bot,
  code: Code2,
  image: ImageIcon,
  reasoning: Brain,
  other: Wrench,
};

export function getToolCategoryIcon(category: ToolCategory): LucideIcon {
  return CATEGORY_ICONS[category] ?? Wrench;
}

export function getWorkGroupHeaderIcon(items: readonly ClassifiableWorkItem[]): LucideIcon {
  if (items.length === 0) {
    return ListChecks;
  }
  const categories = new Set(items.map((item) => classifyWorkItem(item)));
  if (categories.size === 1) {
    const only = items[0];
    return only ? getToolCategoryIcon(classifyWorkItem(only)) : ListChecks;
  }
  const nonReasoning = items.filter((item) => classifyWorkItem(item) !== 'reasoning');
  if (nonReasoning.length > 0) {
    const toolCats = new Set(nonReasoning.map((item) => classifyWorkItem(item)));
    if (toolCats.size === 1) {
      const only = nonReasoning[0];
      return only ? getToolCategoryIcon(classifyWorkItem(only)) : ListChecks;
    }
  }
  return ListChecks;
}

export interface WorkGroupSummaryResult {
  readonly category: ToolCategory | 'mixed';
  readonly summary: string;
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function summarizeWorkGroup(
  items: readonly ClassifiableWorkItem[],
  isRunning = false,
): WorkGroupSummaryResult {
  if (items.length === 0) {
    return { category: 'mixed', summary: isRunning ? 'Working…' : '0 activities' };
  }
  const counts = new Map<ToolCategory, number>();
  for (const item of items) {
    const cat = classifyWorkItem(item);
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  if (counts.size === 1) {
    const onlyEntry = Array.from(counts.entries())[0];
    if (onlyEntry) {
      const [cat, count] = onlyEntry;
      return { category: cat, summary: formatSingleCategorySummary(cat, count, isRunning) };
    }
  }
  const reasoningCount = counts.get('reasoning') ?? 0;
  const toolCount = items.length - reasoningCount;
  if (reasoningCount > 0 && toolCount > 0) {
    return {
      category: 'mixed',
      summary: `Thought & ${pluralize(toolCount, 'tool call', 'tool calls')}`,
    };
  }
  return { category: 'mixed', summary: pluralize(items.length, 'activity', 'activities') };
}

function formatSingleCategorySummary(
  category: ToolCategory,
  count: number,
  isRunning: boolean,
): string {
  switch (category) {
    case 'read':
      return isRunning
        ? `Reading ${pluralize(count, 'file', 'files')}…`
        : `Read ${pluralize(count, 'file', 'files')}`;
    case 'edit':
      return isRunning
        ? `Editing ${pluralize(count, 'file', 'files')}…`
        : `Edited ${pluralize(count, 'file', 'files')}`;
    case 'search':
      return isRunning ? `Searching (${count})…` : `Searched ${pluralize(count, 'time', 'times')}`;
    case 'terminal':
      return isRunning
        ? `Running ${pluralize(count, 'command', 'commands')}…`
        : `Ran ${pluralize(count, 'command', 'commands')}`;
    case 'web':
      return isRunning
        ? `Fetching ${pluralize(count, 'source', 'sources')}…`
        : `Fetched ${pluralize(count, 'source', 'sources')}`;
    case 'mcp':
      return isRunning
        ? `Running ${pluralize(count, 'MCP tool', 'MCP tools')}…`
        : `Ran ${pluralize(count, 'MCP tool', 'MCP tools')}`;
    case 'reasoning':
      return isRunning ? 'Thinking…' : 'Thought';
    case 'todo':
      return 'Tasks';
    case 'image':
      return `Viewed ${pluralize(count, 'image', 'images')}`;
    case 'subagent':
      return `Delegated ${pluralize(count, 'subagent', 'subagents')}`;
    case 'code':
      return `Ran ${pluralize(count, 'code block', 'code blocks')}`;
    default:
      return pluralize(count, 'tool call', 'tool calls');
  }
}

function stripLeadingMarkdownPrefix(line: string): string {
  let result = line.trim();
  while (
    result.startsWith('#') ||
    result.startsWith('>') ||
    result.startsWith('- ') ||
    result.startsWith('* ')
  ) {
    if (result.startsWith('- ') || result.startsWith('* ')) {
      result = result.slice(2).trim();
    } else {
      result = result.slice(1).trim();
    }
  }
  if (result.startsWith('**') && result.endsWith('**') && result.length > 4) {
    result = result.slice(2, -2).trim();
  }
  return result;
}

export function extractLiveThoughtLine(text?: string, preferLatest = false): string {
  if (!text) {
    return '';
  }
  const rawLines = text.split('\n');
  const lines: string[] = [];
  for (const raw of rawLines) {
    const cleaned = stripLeadingMarkdownPrefix(raw);
    if (cleaned.length > 0 && !cleaned.startsWith('```')) {
      lines.push(cleaned);
    }
  }
  if (lines.length === 0) {
    return '';
  }
  const picked = preferLatest ? lines[lines.length - 1] : lines[0];
  return picked ?? '';
}
