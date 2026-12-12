import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ThreadMinimap } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import {
  type IIssueTaskRunModel,
  ITaskBoardService,
  type TurnRow,
} from '../../task-board/task-board.interface';
import { taskBoardMessages } from '../i18n';

function rowIds(row: TurnRow): readonly string[] {
  if (row.type === 'tool_group') {
    return row.ids;
  }
  return row.type === 'assistant_text' || row.type === 'delegation' ? [row.id] : [];
}

function runSections(run: IIssueTaskRunModel | undefined, label: (index: number) => string) {
  return (
    run?.turnIds.flatMap((turnId) => {
      const turn = run.turns.get(turnId);
      return [
        { id: `task-turn-${turnId}`, label: label(turn?.turn.index ?? 1), major: true },
        ...(turn?.rows.flatMap(rowIds).flatMap((id) => {
          const item = run.items.get(id);
          if (!item || item.kind === 'reasoning') {
            return [];
          }
          return [
            {
              id: `task-item-${id}`,
              label: item.text || item.data.command || item.data.tool || item.kind,
              major: false,
            },
          ];
        }) ?? []),
      ];
    }) ?? []
  );
}

export const IssueThreadMinimap = observer(function IssueThreadMinimap({
  issueId,
  selectedTaskId,
}: {
  readonly issueId: string;
  readonly selectedTaskId?: string;
}) {
  const service = useService(ITaskBoardService);
  const t = useTranslator(taskBoardMessages);
  const detail = service.issueDetail(issueId);
  const issue = detail?.issue;
  const taskId = selectedTaskId ?? detail?.activeTask?.taskId ?? detail?.latestTask?.taskId;
  const run = taskId ? service.taskRun(taskId) : undefined;
  const [activeId, setActiveId] = useState(`title-${issueId}`);
  const subIssues = detail?.subIssues;
  const comments = detail?.orderedComments;
  // Read live rows during the observer render, before React caches the props array.
  const turns = runSections(run, (num) => t('turnLabel', { num }));
  const entries = useMemo(() => {
    if (!issue) {
      return [];
    }
    const sections = [
      { id: `title-${issueId}`, label: issue.title, major: true },
      ...(issue.description
        ? [{ id: `description-${issueId}`, label: issue.description, major: false }]
        : []),
      { id: `subissues-${issue.number}`, label: t('subIssuesSection'), major: true },
      ...(subIssues ?? []).map((sub) => ({
        id: `subissue-${sub.issueId}`,
        label: sub.title,
        major: false,
      })),
      { id: `activity-${issueId}`, label: t('activityHeading'), major: true },
      ...(comments ?? []).map((comment) => ({
        id: `comment-${comment.commentId}`,
        label: comment.content,
        major: true,
      })),
      ...turns,
    ];
    return sections.map((entry) => ({ ...entry, active: entry.id === activeId }));
  }, [issue, issueId, subIssues, comments, turns, activeId, t]);
  useEffect(() => {
    const root = document
      .getElementById(`title-${issueId}`)
      ?.closest('[data-slot="issue-thread-scroll"]');
    if (!root) {
      return;
    }
    let frame = 0;
    const update = () => {
      const top = root.getBoundingClientRect().top + 32;
      const visible = entries.filter((entry) => {
        const node = document.getElementById(entry.id);
        return node && !node.closest('[inert]') && node.getBoundingClientRect().top <= top;
      });
      const current = visible.at(-1);
      if (current) {
        setActiveId(current.id);
      }
    };
    const scroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    root.addEventListener('scroll', scroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('scroll', scroll);
    };
  }, [issueId, entries]);
  const select = usePersistCallback((id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      setActiveId(id);
    }
  });
  return <ThreadMinimap entries={entries} onSelect={select} />;
});
