import { usePersistCallback } from '@batonai/ui';
import {
  Badge,
  KanbanBoard,
  KanbanCard,
  KanbanCardHeader,
  KanbanCardMeta,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnFooter,
  KanbanColumnHeader,
  KanbanQuickAdd,
} from '@batonai/ui/components';
import { KanbanPriorityIcon } from '@batonai/ui/icons';
import { memo, useState } from 'react';

export const KanbanQuickAddExample = memo(function KanbanQuickAddExample() {
  const [titles, setTitles] = useState(['审阅任务列表可用性']);
  const addTask = usePersistCallback((title: string) => {
    setTitles((current) => [...current, title]);
  });

  return (
    <div>
      <h3 className="mb-2 text-label font-medium">列尾快速新建</h3>
      <div className="h-80 w-fit max-w-full">
        <KanbanBoard role="region" aria-label="列尾快速新建" dragDisabled columnDragDisabled>
          <KanbanColumn columnId="quick-add" title="待办" count={titles.length}>
            <KanbanColumnHeader title="待办" />
            <KanbanColumnContent>
              {titles.map((title, index) => {
                const identifier = `BTN-${index + 131}`;
                return (
                  <KanbanCard key={identifier} itemId={identifier} aria-label={title} tabIndex={-1}>
                    <KanbanCardHeader
                      identifier={identifier}
                      leading={<KanbanPriorityIcon priority="medium" />}
                    />
                    <span className="mb-2 text-label font-medium">{title}</span>
                    <KanbanCardMeta>
                      <Badge variant="secondary">用户体验</Badge>
                    </KanbanCardMeta>
                  </KanbanCard>
                );
              })}
            </KanbanColumnContent>
            <KanbanColumnFooter>
              <KanbanQuickAdd identifierHint={`BTN-${titles.length + 131}`} onSubmit={addTask} />
            </KanbanColumnFooter>
          </KanbanColumn>
        </KanbanBoard>
      </div>
    </div>
  );
});
