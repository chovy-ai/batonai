/**
 * worker 包装函数，允许将事件处理成 promise 形式.
 */

import { assert } from '../assert';
import { type LvErrorOr, makeError, makeOk, makeOkWith } from '../error';
import { defer } from '../promise';
import { uuid } from '../uuid';
import type {
  PromiseWorkerRawRequest,
  PromiseWorkerRequest,
  PromiseWorkerResponse,
} from './promise-worker.interface';

export class PromiseWorkerMainThread {
  private readonly _deferMap: Map<string, (response: PromiseWorkerResponse<unknown>) => void> =
    new Map();

  constructor(private readonly _worker: Worker) {
    const preMessageHandler = _worker.onmessage?.bind(_worker);
    this._worker.onmessage = (event) => {
      // 如果 worker 在传递进来之前已经绑定过 onmessage.
      // 那么做一层代理确保原本的监听函数不会失效丢失
      preMessageHandler?.(event);

      this._receiveWorkerMsgHandler(event?.data);
    };
  }

  /**
   * 将任务下派给 worker 并等待其返回
   * - 由于 worker 本身运行在独立线程中，所以没必要专门为其设计任务执行队列.
   * */
  public sendTaskToWorker<ReqT, ResT>(
    req: Omit<PromiseWorkerRequest<ReqT> | PromiseWorkerRawRequest, 'pid'> = {},
  ): Promise<LvErrorOr<ResT>> {
    const taskDefer = defer<LvErrorOr<ResT>>();
    const worker = this._worker;
    const id = uuid();

    this._deferMap.set(id, ({ code, msg, data }) => {
      if (code === 0) {
        // The worker reply is correlated with the requested response type by its ID.
        taskDefer.resolve(data ? makeOkWith(data as ResT) : makeOk());
      } else {
        taskDefer.resolve(makeError(code, msg ?? 'no message error.'));
      }
    });
    worker.postMessage({
      pid: id,
      ...req,
    } as PromiseWorkerRequest<ReqT>);
    return taskDefer.promise;
  }

  private _receiveWorkerMsgHandler<ResT>(res?: PromiseWorkerResponse<ResT>) {
    if (!res) {
      return;
    }
    if (!this._check(res)) {
      return;
    }

    const task = this._deferMap.get(res.pid);
    assert(task, `task-${res.pid} is not defined`);
    task(res);
    this._deferMap.delete(res.pid);
  }

  private _check<ResT>(res?: PromiseWorkerResponse<ResT>): res is PromiseWorkerResponse<ResT> {
    if (!res) {
      return false;
    }
    const keyMap = ['pid'];
    if (keyMap.map((key) => key in res).includes(false)) {
      return false;
    }
    return true;
  }
}
