import { memo } from 'react';
import type { ConversationPart } from './preview-conversation-types';
import { PreviewPart } from './preview-part';
import { PreviewToolGroup } from './preview-tool-group';

type ToolPart = Extract<ConversationPart, { kind: 'tool' }>;
type WorkEntry =
  | { kind: 'part'; part: ConversationPart }
  | { kind: 'tools'; key: string; tools: ToolPart[] };

function groupTools(parts: readonly ConversationPart[]): WorkEntry[] {
  const entries: WorkEntry[] = [];
  for (const part of parts) {
    const previous = entries.at(-1);
    if (part.kind !== 'tool') {
      entries.push({ kind: 'part', part });
    } else if (previous?.kind === 'tools') {
      previous.tools.push(part);
    } else {
      entries.push({ kind: 'tools', key: part.id, tools: [part] });
    }
  }
  return entries;
}

export const PreviewWorkSection = memo(function PreviewWorkSection({
  parts,
  pending,
  onDisclosureChange,
}: {
  parts: readonly ConversationPart[];
  pending: boolean;
  onDisclosureChange: (open: boolean) => void;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      {groupTools(parts).map((entry) => {
        if (entry.kind === 'part') {
          return (
            <PreviewPart
              key={entry.part.id}
              part={entry.part}
              pending={pending}
              onDisclosureChange={onDisclosureChange}
            />
          );
        }
        return (
          <PreviewToolGroup
            key={entry.key}
            groupId={entry.key}
            tools={entry.tools}
            pending={pending}
            onDisclosureChange={onDisclosureChange}
          />
        );
      })}
    </div>
  );
});
