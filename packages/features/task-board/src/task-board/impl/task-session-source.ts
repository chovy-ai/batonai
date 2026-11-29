import type { ITaskBoardDataService } from '@batonai/data-service';
import type { ISessionSource } from '@batonai/session-base';
import {
  describeTaskBoardError,
  taskToolErrorMessage,
  taskTurnErrorMessage,
} from '../../common/task-board-error';

/** Binds task and issue IDs; data-service owns protocol conversion. */
export function taskSessionSource(
  taskId: string,
  issueId: string,
  data: ITaskBoardDataService,
): ISessionSource {
  return {
    load: (limit, signal) => data.listTaskTurns(taskId, 0, limit, signal),
    listTurns: (before, limit, signal) => data.listTaskTurns(taskId, before, limit, signal),
    listEvents: (after, limit, signal) => data.listTaskEvents(taskId, after, limit, signal),
    subscribe: (receive) => data.subscribeIssueTask(taskId, receive),
    answerInteraction: (id, answer) => data.answerIssueInteraction(issueId, id, answer),
    describeError: describeTaskBoardError,
    feedback: {
      turnError: taskTurnErrorMessage,
      toolError: taskToolErrorMessage,
      queueError: taskToolErrorMessage,
    },
  };
}
