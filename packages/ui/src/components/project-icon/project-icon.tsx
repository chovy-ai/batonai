import { memo, useState } from 'react';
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
}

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
}: ProjectIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | undefined>();
  const handleError = usePersistCallback(() => {
    setFailedUrl(iconDataUrl);
  });

  if (isDefault || (!iconDataUrl && !monogram)) {
    return (
      <span
        aria-hidden="true"
        data-slot="project-icon"
        data-tier="empty"
        className="inline-block size-4.5 shrink-0 rounded-xs border border-dashed border-control opacity-70"
      />
    );
  }

  if (iconDataUrl && failedUrl !== iconDataUrl) {
    return (
      <span
        aria-hidden="true"
        data-slot="project-icon"
        data-tier="repo"
        className="inline-grid size-4.5 shrink-0 place-items-center overflow-hidden rounded-xs border border-divider bg-card p-px"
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
        'inline-grid size-4.5 shrink-0 place-items-center rounded-xs font-mono text-[10px] leading-none font-semibold',
        BADGE_TONES[toneIndex],
      )}
    >
      {monogram}
    </span>
  );
});
