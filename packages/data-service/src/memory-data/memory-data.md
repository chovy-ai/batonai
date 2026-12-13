# memory-data

`IMemoryDataService` 封装 `MemoryService` 的 7 个只读浏览与整理配置 RPC：`ListMemoryStores`、`ListMemoryFiles`、`ReadMemoryFile`、`GetMemorySettings`、`UpdateMemorySettings`、`ListDreamingRuns`、`RunDreaming`。

读操作支持通过 `AbortSignal` 取消。服务无状态，调用可以并发。请求错误原样传播，响应载荷校验失败抛出 `MemoryDataError`。
