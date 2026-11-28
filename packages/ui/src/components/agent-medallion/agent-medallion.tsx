import { Avatar as Primitive } from 'radix-ui';
import { memo } from 'react';
import { Bot, Pencil } from '../../icons';
import { cn } from '../../lib/cn';

const sizes = {
  breadcrumb: 'size-5 rounded-(--baton-radius-agent-breadcrumb) [&_svg]:size-2.5 text-micro',
  navigation: 'size-8.5 rounded-(--baton-radius-agent-navigation) [&_svg]:size-4.25 text-section',
  hero: 'size-14.5 rounded-(--baton-radius-2xl) [&_svg]:size-7.25 text-heading',
  profile: 'size-15 rounded-(--baton-radius-2xl) [&_svg]:size-7.5 text-heading',
};
const iconSizes = {
  breadcrumb: 'size-2.5',
  navigation: 'size-4.25',
  hero: 'size-7.25',
  profile: 'size-7.5',
};
export interface AgentMedallionProps {
  name: string;
  src?: string;
  emoji?: string;
  size?: keyof typeof sizes;
  status?: 'available' | 'unavailable' | 'archived';
  editLabel?: string;
  onEdit?: () => void;
}

export const AgentMedallion = memo(function AgentMedallion({
  name,
  src,
  emoji,
  size = 'hero',
  status,
  editLabel,
  onEdit,
}: AgentMedallionProps) {
  const content = (
    <span className="relative inline-flex shrink-0" data-slot="agent-medallion">
      <Primitive.Root
        role="img"
        aria-label={name}
        className={cn(
          'inline-flex overflow-hidden bg-agent-avatar text-accent ring-shadow-avatar',
          sizes[size],
        )}
      >
        {src && <Primitive.Image src={src} alt="" className="size-full object-cover" />}
        <Primitive.Fallback className="m-auto" aria-hidden="true">
          {emoji ?? <Bot className={iconSizes[size]} weight="duotone" />}
        </Primitive.Fallback>
      </Primitive.Root>
      {status && (
        <span
          data-slot="agent-status-dot"
          aria-hidden="true"
          className={cn(
            'absolute right-(--baton-agent-status-offset) bottom-(--baton-agent-status-offset) size-(--baton-agent-status-size) rounded-full ring-shadow-status',
            status === 'available'
              ? 'bg-success-foreground'
              : status === 'unavailable'
                ? 'bg-warning-foreground'
                : 'bg-muted-foreground',
          )}
        />
      )}
      {onEdit && (
        <span
          aria-hidden="true"
          className="absolute -right-2.25 -bottom-2.25 flex size-5.5 items-center justify-center rounded-full bg-card text-foreground ring-shadow-control"
        >
          <Pencil size={12} />
        </span>
      )}
    </span>
  );
  return onEdit ? (
    <button
      type="button"
      aria-label={editLabel}
      onClick={onEdit}
      className="inline-grid justify-items-center gap-3 rounded-lg text-micro text-faint-foreground outline-none focus-visible:ring-shadow-control"
    >
      {content}
      {editLabel}
    </button>
  ) : (
    content
  );
});
