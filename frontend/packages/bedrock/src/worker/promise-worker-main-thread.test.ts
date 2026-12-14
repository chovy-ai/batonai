import { assert, requireNonNil } from '../assert';
import { PromiseWorkerMainThread } from './promise-worker-main-thread';

class MockWebWorker {
  public onmessage: ((e: MessageEvent) => void) | null = null;
  public postMessage!: (message: unknown) => void;

  constructor(postMessage: (message: unknown) => void) {
    this.postMessage = postMessage;
  }

  triggerMessage(e: MessageEvent) {
    requireNonNil(this.onmessage)(e);
  }

  terminate() {
    // ...
  }
}

describe('promise-worker-main-thread', () => {
  // 普通open
  test('base1', async () => {
    const fn1 = vi.fn();
    const postMessageFn = vi.fn();

    const worker = new MockWebWorker(postMessageFn);
    worker.onmessage = fn1;
    const mainThread = new PromiseWorkerMainThread(worker as unknown as Worker);

    const task = {};
    const defer = mainThread.sendTaskToWorker(task);
    expect(postMessageFn).toBeCalledWith(expect.objectContaining(task));

    const [firstArg] = requireNonNil(postMessageFn.mock.calls[0]);

    const resp = {
      pid: firstArg.pid,
      code: 0,
      data: 1,
    };
    const resp1 = {
      pid: `${firstArg.pid}1111`,
      code: 0,
      data: 1,
    };
    // @ts-expect-error type error 不去模拟完整的 MessageEvent 对象了。就将就一个用到的数据结构算了
    expect(() => worker.onmessage({ data: resp1 })).toThrowError();
    expect(fn1).toBeCalledWith({ data: resp1 }); // 外面的监听正常触发

    await new Promise(process.nextTick);

    // @ts-expect-error type error
    worker.onmessage({ data: resp });
    expect(fn1).toBeCalledWith({ data: resp }); // 外面的监听正常触发
    await new Promise(process.nextTick);

    const res = await defer;
    expect(res.ok).toBe(true);
    assert(res.ok);
    expect(res.code).toBe(0);
    expect(res.value).toBe(resp.data);
  });

  test('reject', async () => {
    const fn1 = vi.fn();
    const postMessageFn = vi.fn();

    const worker = new MockWebWorker(postMessageFn);
    worker.onmessage = fn1;
    const mainThread = new PromiseWorkerMainThread(worker as unknown as Worker);

    const task = {};
    const defer = mainThread.sendTaskToWorker(task);
    expect(postMessageFn).toBeCalledWith(expect.objectContaining(task));

    const [firstArg] = requireNonNil(postMessageFn.mock.calls[0]);
    const resp = {
      pid: firstArg.pid,
      code: -1,
      msg: 'error',
    };
    // @ts-expect-error type error 不去模拟完整的 MessageEvent 对象了。就将就一个用到的数据结构算了
    worker.onmessage({ data: resp });

    const res = await defer;
    expect(res.ok).toBe(false);
    expect(res.code).toBe(-1);
    expect(res.msg).toBe('error');
  });
});
