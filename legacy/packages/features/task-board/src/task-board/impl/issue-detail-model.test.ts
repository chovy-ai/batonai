import { autorun, runInAction } from 'mobx';
import { expect, it } from 'vitest';
import { makeTask } from '../../test-support/task-board-fixture.test';
import { IssueDetailModel } from './issue-detail-model';

it('preserves execution numbers when a new run arrives, independently of conversation turns', () => {
  const detail = new IssueDetailModel('issue-1');
  const observed: Array<number | undefined> = [];
  const stop = autorun(() => observed.push(detail.taskRunNumbers.get('run-2')));
  const older = makeTask({ taskId: 'run-1', turnId: 'turn-12', startSeq: 180 });
  const newer = makeTask({ taskId: 'run-2', turnId: 'turn-1', startSeq: 1 });
  runInAction(() => {
    detail.tasks = [newer, older];
  });
  expect(detail.taskRunNumbers.get('run-1')).toBe(1);
  expect(detail.taskRunNumbers.get('run-2')).toBe(2);
  runInAction(() => {
    detail.tasks = [makeTask({ taskId: 'run-3' }), newer, older];
  });
  expect(detail.taskRunNumbers.get('run-1')).toBe(1);
  expect(detail.taskRunNumbers.get('run-2')).toBe(2);
  expect(detail.taskRunNumbers.get('run-3')).toBe(3);
  expect(detail.taskRunNumbers.get('missing')).toBeUndefined();
  expect(observed).toEqual([undefined, 2, 2]);
  stop();
});
