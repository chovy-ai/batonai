import { type MouseEventHandler, memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { BookOpen, ChevronRight, FileText, Folder, FolderOpen, Lock, Trash } from '../../icons';
import type { FileTreeRow } from './file-tree-types';

function rowIcon(node: FileTreeRow['node'], open: boolean) {
  if (node.icon === 'trash') {
    return Trash;
  }
  if (node.kind === 'folder') {
    return open ? FolderOpen : Folder;
  }
  return node.icon === 'lock' ? BookOpen : FileText;
}

export const FileTreeItem = memo(function FileTreeItem({
  row: { node, level, index, total },
  id,
  active,
  selected,
  open,
  onClick,
}: {
  row: FileTreeRow;
  id: string;
  active: boolean;
  selected: boolean;
  open: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
}) {
  const t = useTranslator(uiMessages);
  const folder = node.kind === 'folder';
  const Icon = rowIcon(node, open);
  const suffixStart = folder ? -1 : node.label.lastIndexOf('.');
  const suffix = suffixStart > 0 ? node.label.slice(suffixStart) : '';
  const basename = suffix ? node.label.slice(0, suffixStart) : node.label;
  return (
    <button
      type="button"
      tabIndex={-1}
      role="treeitem"
      id={id}
      data-node={node.id}
      data-active={active || undefined}
      aria-level={level}
      aria-posinset={index + 1}
      aria-setsize={total}
      aria-expanded={folder ? open : undefined}
      aria-selected={folder ? undefined : selected}
      aria-label={folder ? undefined : node.label}
      aria-description={node.icon === 'lock' ? t('readOnly') : undefined}
      style={{ paddingInlineStart: `calc(var(--baton-space-unit) * ${2 + (level - 1) * 4.75})` }}
      onClick={onClick}
      className="relative flex h-6 w-full min-w-0 cursor-default items-center gap-1.5 rounded-md pr-1.5 text-left text-label hover:bg-secondary/50 aria-selected:bg-selection/60 group-focus-visible:data-active:outline-2 group-focus-visible:data-active:-outline-offset-2 group-focus-visible:data-active:outline-ring"
    >
      {level > 1 && (
        <span
          aria-hidden="true"
          className="baton-tree-guides pointer-events-none absolute inset-y-0 left-3.5"
          style={{ width: `calc(var(--baton-space-unit) * ${(level - 1) * 4.75})` }}
        />
      )}
      <span className="flex w-3.5 shrink-0 items-center justify-center text-muted-foreground">
        {folder && (
          <ChevronRight size={14} aria-hidden="true" className={open ? 'rotate-90' : undefined} />
        )}
      </span>
      <Icon
        size={14}
        aria-hidden="true"
        className={folder ? 'shrink-0 text-muted-foreground' : 'shrink-0 text-link'}
      />
      <span className="flex min-w-0">
        <span className="truncate">{basename}</span>
        {suffix && <span className="shrink-0">{suffix}</span>}
      </span>
      {node.kind === 'folder' && node.count !== undefined && (
        <span className="ml-auto text-caption text-muted-foreground tabular-nums">
          {node.count}
        </span>
      )}
      {node.icon === 'lock' && (
        <span className="ml-auto text-muted-foreground">
          <Lock size={14} aria-hidden="true" />
        </span>
      )}
    </button>
  );
});
