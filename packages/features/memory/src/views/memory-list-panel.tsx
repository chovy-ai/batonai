import { cn } from '@batonai/ui';
import { Button } from '@batonai/ui/components';
import { Trash2 } from '@batonai/ui/icons';
import type { MouseEvent } from 'react';
import type { MemoryHit, MemoryTrashEntry } from '../memory/contract/memory.interface';

export type MemoryListPanelProps =
  | {
      readonly kind: 'trash';
      readonly entries: readonly MemoryTrashEntry[];
      readonly selectedTrashPath: string | null;
      readonly emptyLabel: string;
      readonly formatDeleted: (iso: string) => string;
      readonly onSelectTrash: (event: MouseEvent<HTMLButtonElement>) => void;
    }
  | {
      readonly kind: 'search';
      readonly hits: readonly MemoryHit[];
      readonly selectedPath: string | null;
      readonly emptyLabel: string;
      readonly onSelectFile: (event: MouseEvent<HTMLButtonElement>) => void;
    };

export function MemoryListPanel(props: MemoryListPanelProps) {
  if (props.kind === 'trash') {
    if (props.entries.length === 0) {
      return <p className="p-4 text-center text-xs text-muted-foreground">{props.emptyLabel}</p>;
    }
    return (
      <ul className="flex flex-col gap-0.5 p-2">
        {props.entries.map((item) => {
          const selected = props.selectedTrashPath === item.trashPath;
          return (
            <li key={item.trashPath}>
              <Button
                variant="ghost"
                size="sm"
                data-trash-path={item.trashPath}
                onClick={props.onSelectTrash}
                className={cn(
                  'h-auto w-full flex-col items-start gap-0.5 px-2.5 py-1.5 text-left text-xs font-normal',
                  selected && 'bg-accent text-accent-foreground font-medium',
                )}
              >
                <span className="flex w-full items-center gap-1.5">
                  <Trash2 className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{item.title || item.originalPath}</span>
                </span>
                <span className="w-full truncate text-2xs text-muted-foreground">
                  {item.originalPath}
                </span>
                {item.deletedAt ? (
                  <span className="text-2xs text-muted-foreground">
                    {props.formatDeleted(item.deletedAt)}
                  </span>
                ) : null}
              </Button>
            </li>
          );
        })}
      </ul>
    );
  }

  if (props.hits.length === 0) {
    return <p className="p-4 text-center text-xs text-muted-foreground">{props.emptyLabel}</p>;
  }
  return (
    <ul className="flex flex-col gap-0.5 p-2">
      {props.hits.map((hit) => {
        const selected = props.selectedPath === hit.path;
        return (
          <li key={hit.path}>
            <Button
              variant="ghost"
              size="sm"
              data-file-path={hit.path}
              onClick={props.onSelectFile}
              className={cn(
                'h-auto w-full flex-col items-start gap-0.5 px-2.5 py-1.5 text-left text-xs font-normal',
                selected && 'bg-accent text-accent-foreground font-medium',
              )}
            >
              <span className="w-full truncate font-medium">{hit.title || hit.path}</span>
              <span className="w-full truncate text-2xs text-muted-foreground">{hit.path}</span>
              {hit.snippet ? (
                <span className="line-clamp-2 w-full text-2xs text-muted-foreground">
                  {hit.snippet}
                </span>
              ) : null}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
