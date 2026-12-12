import {
  Avatar,
  Badge,
  Button,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanColumnFeedback,
  KanbanColumnHeader,
  KanbanTaskCard,
  RunStatusIcon,
  type RunStatusValue,
} from '@batonai/ui/components';
import { CalendarDays, KanbanPriorityIcon, ListChecks, TriangleAlert } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import { WorkbenchMatrix } from './component-workbench';
import { KanbanQuickAddExample } from './kanban-quick-add-example';

const runs = [
  ['queued', '排队中'],
  ['running', '运行中'],
  ['pending', '等待你处理'],
  ['completed', '已完成'],
  ['failed', '失败'],
  ['interrupted', '已停止'],
] as const satisfies readonly (readonly [RunStatusValue, string])[];

export const KanbanStateMatrix = memo(function KanbanStateMatrix() {
  const [retry, setRetry] = useState(false);
  const [moved, setMoved] = useState(false);

  return (
    <div className="catalog-panel-flow space-y-4">
      <WorkbenchMatrix
        examples={[
          {
            label: '缺省字段 · 只读卡片',
            sample: (
              <KanbanTaskCard
                itemId="empty"
                title="设计任务提醒"
                identifier="BTN-116"
                draggable={false}
              />
            ),
          },
          {
            label: '长标题 · 描述和标签溢出',
            sample: (
              <KanbanTaskCard
                itemId="long"
                title="验证跨列拖拽以后卡片的位置是否会在窗口变化时保持正确排列"
                identifier="BTN-118"
                description="核对窄屏、键盘操作和滚动反馈，长描述会在这里折叠。"
                priority={<KanbanPriorityIcon priority="urgent" />}
                draggable={false}
                tags={
                  <>
                    <Badge variant="secondary">本地服务</Badge>
                    <Badge variant="secondary">稳定性</Badge>
                    <Badge variant="outline">+2</Badge>
                  </>
                }
              />
            ),
          },
          {
            label: '已选中 · 负责人 · 已逾期 · 子任务进度',
            sample: (
              <KanbanTaskCard
                itemId="overdue"
                title="校验智能体中断后的任务进度"
                identifier="BTN-119"
                assignee={<Avatar name="陈默" size="sm" />}
                metadata={
                  <>
                    <span className="inline-flex items-center gap-1 text-destructive">
                      <CalendarDays size={12} /> 11 月 6 日
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ListChecks size={12} /> 2 / 4
                    </span>
                  </>
                }
                selected
                draggable={false}
              />
            ),
          },
          ...runs.map(([status, label]) => ({
            label,
            sample: (
              <KanbanTaskCard
                itemId={status}
                title="校验本地任务状态"
                activity={<RunStatusIcon status={status} />}
                identifier="BTN-120"
                draggable={false}
              />
            ),
          })),
          { label: '首次加载', sample: <KanbanColumnFeedback status="loading" /> },
          { label: '分页加载', sample: <KanbanColumnFeedback status="loading-more" /> },
          { label: '没有更多任务', sample: <KanbanColumnFeedback status="complete" /> },
          {
            label: '加载失败与重试',
            sample: retry ? (
              <KanbanColumnFeedback status="loading" />
            ) : (
              <KanbanColumnFeedback status="error" onRetry={() => setRetry(true)} />
            ),
          },
        ]}
      />
      <div className="h-64 border-y border-divider">
        <KanbanBoard
          role="region"
          aria-label="拖放反馈状态"
          tabIndex={0}
          cardSortingDisabled
          onCardMove={() => setMoved(true)}
        >
          <KanbanColumn columnId="editable" title="已排序" count={moved ? 0 : 1}>
            <KanbanColumnHeader title="已排序" />
            <KanbanColumnContent isEmpty={moved} emptyMessage="无任务">
              {!moved && (
                <KanbanTaskCard itemId="test-drop" title="拖动这张卡片" identifier="BTN-130" />
              )}
            </KanbanColumnContent>
          </KanbanColumn>
          <KanbanColumn
            columnId="blocked"
            title="禁止放入"
            count={0}
            dropDisabled
            dropDisabledMessage="此列不接受任务"
          >
            <KanbanColumnHeader
              title="禁止放入"
              icon={<TriangleAlert size={14} aria-hidden="true" />}
            />
            <KanbanColumnContent isEmpty emptyMessage="无任务" />
          </KanbanColumn>
          <KanbanColumn columnId="empty" title="可放入" count={Number(moved)}>
            <KanbanColumnHeader
              title="可放入"
              actions={
                moved ? (
                  <Button size="xs" variant="ghost" onClick={() => setMoved(false)}>
                    重置
                  </Button>
                ) : undefined
              }
            />
            <KanbanColumnContent isEmpty={!moved}>
              {moved && (
                <KanbanTaskCard
                  itemId="test-drop"
                  title="拖动这张卡片"
                  identifier="BTN-130"
                  draggable={false}
                />
              )}
            </KanbanColumnContent>
          </KanbanColumn>
        </KanbanBoard>
      </div>
      <KanbanQuickAddExample />
    </div>
  );
});
