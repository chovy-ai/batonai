import { memo, useState } from 'react';
import { useDashedRing } from '../../hooks/use-dashed-ring';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Image } from '../image/image';

const BADGE_TONES = [
  'bg-project-badge-0 text-project-badge-0-foreground',
  'bg-project-badge-1 text-project-badge-1-foreground',
  'bg-project-badge-2 text-project-badge-2-foreground',
  'bg-project-badge-3 text-project-badge-3-foreground',
  'bg-project-badge-4 text-project-badge-4-foreground',
  'bg-project-badge-5 text-project-badge-5-foreground',
  'bg-project-badge-6 text-project-badge-6-foreground',
  'bg-project-badge-7 text-project-badge-7-foreground',
] as const;

function canonicalProjectKey(raw: string): string {
  const normalized = raw.trim().replaceAll('\\', '/').replace(/\/+$/, '');
  return normalized.replace(/\/(?:\.claude\/)?worktrees\/[^/]+$/, '');
}

export function projectToneIndex(colorKey: string): number {
  const key = canonicalProjectKey(colorKey);
  if (!key) {
    return 0;
  }
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % BADGE_TONES.length;
}

export interface ProjectIconProps {
  /** Monogram label (1-2 chars) rendered in Tier 3 fallback. */
  readonly monogram?: string;
  /** True when the conversation does not belong to a registered project (Tier 1). */
  readonly isDefault?: boolean;
  /** Safe data URL for a discovered repository icon (Tier 2). */
  readonly iconDataUrl?: string;
  /** Directory or canonical project path used to deterministically assign a Tier 3 hue. */
  readonly colorKey?: string;
  /** Visual size preset: 'compact' (18px, task sidebar), 'sm' (18px, sidebar), 'md' (20px, picker dialogs), or 'lg' (30px, inspector header). Default 'sm'. */
  readonly size?: 'xs' | 'compact' | 'sm' | 'md' | 'picker' | 'lg' | 'inspector';
}

const SIZE_CLASSES = {
  inspector: {
    box: 'size-8 rounded-(--baton-radius-stream-control)',
    text: 'font-sans text-caption font-bold',
  },
  xs: { box: 'size-4 rounded-sm', text: 'font-sans text-micro font-bold' },
  compact: {
    box: 'size-4.5 rounded-(--baton-radius-project-compact) [--baton-radius-badge-ring:var(--baton-radius-project-compact)]',
    text: 'font-sans text-stream-chip font-bold',
  },
  sm: {
    box: 'size-4.5 rounded-sm',
    text: 'text-stream-chip tracking-tight',
  },
  md: {
    box: 'size-5 rounded-(--baton-radius-thumbnail) [--baton-radius-badge-ring:var(--baton-radius-thumbnail)]',
    text: 'text-stream-chip font-bold',
  },
  picker: {
    box: 'size-5.5 rounded-(--baton-radius-thumbnail) [--baton-radius-badge-ring:var(--baton-radius-thumbnail)]',
    text: 'text-stream-chip font-semibold',
  },
  lg: {
    box: 'size-7.5 rounded-md [--baton-radius-badge-ring:var(--baton-radius-md)]',
    text: 'font-sans text-micro font-bold',
  },
} as const;

/**
 * Three-tier project identity icon:
 * 1. Empty dashed badge for unassigned/default conversations.
 * 2. Repository-provided local icon (with automatic fallback on error).
 * 3. Deterministic per-directory colored monogram badge.
 */
export const ProjectIcon = memo(function ProjectIcon({
  monogram,
  isDefault = false,
  iconDataUrl,
  colorKey,
  size = 'sm',
}: ProjectIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | undefined>();
  const handleError = usePersistCallback(() => {
    setFailedUrl(iconDataUrl);
  });
  const sizing = SIZE_CLASSES[size];
  const empty = isDefault || (!iconDataUrl && !monogram);
  const ringRef = useDashedRing<HTMLSpanElement>(empty ? 'badge' : undefined);

  if (empty) {
    return (
      <span
        ref={ringRef}
        aria-hidden="true"
        data-slot="project-icon"
        data-tier="empty"
        className={cn(
          'relative inline-block shrink-0 ring-shadow-dashed-badge forced-colors:border forced-colors:border-dashed forced-colors:border-control',
          sizing.box,
        )}
      />
    );
  }

  if (iconDataUrl && failedUrl !== iconDataUrl) {
    return (
      <span
        aria-hidden="true"
        data-slot="project-icon"
        data-tier="repo"
        className={cn(
          'inline-grid shrink-0 place-items-center overflow-hidden bg-card p-px ring-shadow-divider forced-colors:border forced-colors:border-divider',
          sizing.box,
        )}
      >
        <Image
          src={iconDataUrl}
          alt=""
          onError={handleError}
          className="size-full object-contain"
        />
      </span>
    );
  }

  const toneIndex = projectToneIndex(colorKey || monogram || '');
  return (
    <span
      aria-hidden="true"
      data-slot="project-icon"
      data-tier="monogram"
      data-tone={toneIndex}
      className={cn(
        'inline-grid shrink-0 place-items-center font-mono leading-none font-semibold',
        sizing.box,
        sizing.text,
        BADGE_TONES[toneIndex],
      )}
    >
      <span
        className={
          size === 'md' ? 'relative top-[0.5px]' : size === 'picker' ? 'relative top-px' : undefined
        }
      >
        {monogram}
      </span>
    </span>
  );
});
