import {
  ConversationArchivedSection,
  ConversationListItem,
  ProjectIcon,
} from '@batonai/ui/components';
import { useState } from 'react';
import { noop } from './stream-fixtures';

const rows = [
  { title: 'Antigravity ACP…', time: '13m', badge: 'NM' },
  { title: 'GitHub core layer…', time: '42m', badge: 'NM' },
  { title: 'Inspect disk usage…', time: '22h', badge: undefined },
];

export function ArchivedScene() {
  const [open, setOpen] = useState(true);
  return (
    <main
      data-slot="archived-scene"
      className="overflow-hidden rounded-[9px] bg-background"
      style={{ width: 284, margin: 40 }}
    >
      <ConversationArchivedSection
        docked
        open={open}
        onOpenChange={setOpen}
        count={136}
        loadMoreLabel="Show 25 more"
        onLoadMore={noop}
      >
        {rows.map((row) => (
          <ConversationListItem
            key={row.title}
            muted
            title={row.title}
            timestamp={row.time}
            projectBadge={
              <ProjectIcon
                size="md"
                monogram={row.badge}
                colorKey="/a/new-multica"
                isDefault={!row.badge}
              />
            }
            onSelect={noop}
          />
        ))}
      </ConversationArchivedSection>
    </main>
  );
}
