import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, TruncatedText } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentService, type MemorySelection } from '../../agent/agent.interface';
import { agentMessages } from '../i18n';
import { memoryCategoryKeys, memoryRelativeDate } from '../shared/memory-presentation';

const categoryDots: Readonly<Record<string, string>> = {
  feedback: 'bg-accent',
  project: 'bg-mcp-foreground',
  reference: 'bg-success-foreground',
};

export const AgentMemoryItem = observer(function AgentMemoryItem({
  agentId,
  path,
  trash = false,
  separator,
  onSelect,
}: {
  agentId: string;
  path: string;
  trash?: boolean;
  separator?: boolean;
  onSelect: (selection: MemorySelection) => void;
}) {
  const t = useTranslator(agentMessages);
  const locale = useLocale();
  const model = useService(IAgentService).memory(agentId);
  const entry = trash
    ? model?.trash.find((item) => item.trashPath === path)
    : model?.entries.find((item) => item.path === path);
  const fullPath = entry && 'originalPath' in entry ? entry.originalPath : path;
  const segments = fullPath.split('/');
  const category = segments[0] ?? '';
  const key = memoryCategoryKeys[category];
  const directory = [key ? t(key) : category, ...segments.slice(1, -1)].join('/');
  const slug = segments.at(-1)?.replace(/\.md$/u, '') ?? '';
  const active =
    model?.selected.kind === 'entry'
      ? !trash && model.selected.path === path
      : model?.selected.kind === 'trash' && trash && model.selected.trashPath === path;
  const open = usePersistCallback(() =>
    onSelect(trash ? { kind: 'trash', trashPath: path } : { kind: 'entry', path }),
  );
  const updatedAt = entry && ('deletedAt' in entry ? entry.deletedAt : entry.updatedAt);
  const dot = categoryDots[category] ?? 'bg-muted-foreground';
  return (
    <div className="relative px-3 pb-1.5">
      {separator && !active && (
        <span aria-hidden="true" className="absolute -top-0.75 inset-x-5.5 h-px ring-shadow-top" />
      )}
      <Button
        size="memory-row"
        variant={active ? 'memory-selected' : 'memory-row'}
        onClick={open}
        aria-current={active ? 'page' : undefined}
      >
        <span className="min-w-0 text-task-property">
          <TruncatedText text={entry?.title || slug} focusable={false} />
        </span>
        <span className="relative -top-px flex min-w-0 items-center gap-1.25 text-micro font-normal text-faint-foreground">
          <span
            aria-hidden="true"
            className={`size-1.5 shrink-0 translate-x-px rounded-full ${dot} ${active ? '' : 'opacity-80'}`}
          />
          <span
            className={`relative -top-px min-w-5.75 max-w-24 truncate text-muted-foreground ${active ? 'font-medium' : ''}`}
          >
            {directory}
          </span>
          <span className="min-w-0 flex-1 truncate font-mono">· {slug}</span>
          <span className="relative -top-px ml-1 shrink-0">
            {updatedAt ? memoryRelativeDate(updatedAt, locale) : '—'}
          </span>
        </span>
      </Button>
    </div>
  );
});
