/**
 * worker 包装函数，允许将事件处理成 promise 形式.
 */
import type {
  PromiseWorkerRawRequest,
  PromiseWorkerRequest,
  PromiseWorkerResponse,
} from './promise-worker.interface';

export abstract class PromiseWorkerWorkerThread {
  constructor() {
    self.onmessage = (event) => {
      this._receiveMainThreadMsgHandler(event?.data);
    };
  }

  /**
   * 将任务下派给 worker 并等待其返回
   * - 由于 worker 本身运行在独立线程中，所以没必要专门为其设计任务执行队列.
   * */
  protected _sendSuccessToMainThread<ReqT, ResT>(
    req: PromiseWorkerRequest<ReqT> | PromiseWorkerRawRequest,
    result?: ResT,
  ): void {
    self.postMessage({
      pid: req.pid,
      code: 0,
      data: result,
    } as PromiseWorkerResponse<ResT>);
  }

  protected _sendFailToMainThread<ReqT>(
    req: PromiseWorkerRequest<ReqT> | PromiseWorkerRawRequest,
    errCode: number,
    message?: string,
  ): void {
    self.postMessage({
      pid: req.pid,
      code: errCode,
      msg: message,
    } as PromiseWorkerResponse<unknown>);
  }

  protected abstract _messageHandler(
    req: PromiseWorkerRequest<unknown> | PromiseWorkerRawRequest,
  ): void;

  private _receiveMainThreadMsgHandler<ReqT>(req?: PromiseWorkerRequest<ReqT>) {
    if (!req) {
      return;
    }
    if (!this._check(req)) {
      return;
    }

    try {
      this._messageHandler(req);
    } catch (err) {
      this._sendFailToMainThread(req, -1, (err as Error).message ?? 'unknown error.');
    }
  }

  private _check<ReqT>(req: PromiseWorkerRequest<ReqT>): req is PromiseWorkerRequest<ReqT> {
    const keyMap = ['pid'];
    if (keyMap.map((key) => key in req).includes(false)) {
      return false;
    }
    return true;
  }
}
