/**
 * 将 worker 转 inline worker 的帮助函数，为了性能考虑，SCM 会在构建线上项目时将资源依赖都打包上传到 cdn 处。
 * 包括 worker.js，但是这种策略违反同源加载策略。所以为了应对这种问题，我们需要将 worker 进行强制内联处理.
 *
 * 由于 webpack AST 的约束限制.必须严格使用以下语法申明 worker：
 * new Worker(new URL('xxx.js', import.meta.url)
 * 字符上必须严格匹配。所以导入使用 CorsWorker 时，需要将其强行 alias
 * import { CorsWorker as Worker } from '@batonai/bedrock/worker';
 * )
 */
import type { IDisposable } from '../dispose';

export class CorsWorker implements IDisposable {
  private readonly _worker: Worker;

  constructor(url: string | URL) {
    const absoluteUrl = new URL(url, window.location.href).toString();
    const workerSource = `\
	const urlString = ${JSON.stringify(absoluteUrl)}
	const originURL = new URL(urlString)
	const originalImportScripts = self.importScripts
	self.importScripts = (url) => originalImportScripts.call(self, new URL(url, originURL).toString())
	importScripts(urlString);
	`;
    const blob = new Blob([workerSource], { type: 'application/javascript' });
    const objectURL = URL.createObjectURL(blob);
    this._worker = new Worker(objectURL);
    URL.revokeObjectURL(objectURL);
  }

  getWorker() {
    return this._worker;
  }

  dispose(): void {
    this._worker.terminate();
  }
}
