import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { MenuCheckboxItem } from '../menu/menu-checkbox-item';
import { normalizeLabelHexColor, type PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestLabelCheckboxItemProps {
  readonly label: PullRequestLabelView;
  readonly checked: boolean;
  readonly count?: number;
  readonly onToggle: (name: string) => void;
}

export const PullRequestLabelCheckboxItem = memo(function PullRequestLabelCheckboxItem({
  label,
  checked,
  count,
  onToggle,
}: PullRequestLabelCheckboxItemProps) {
  const dot = normalizeLabelHexColor(label.color);
  const handleCheckedChange = usePersistCallback(() => {
    onToggle(label.name);
  });

  return (
    <MenuCheckboxItem checked={checked} onCheckedChange={handleCheckedChange}>
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden
          className="size-2.5 shrink-0 rounded-full bg-muted-foreground"
          style={dot ? { backgroundColor: dot } : undefined}
        />
        <span className="min-w-0 flex-1 truncate">{label.name}</span>
        {count !== undefined && count > 0 ? (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{count}</span>
        ) : null}
      </span>
    </MenuCheckboxItem>
  );
});
