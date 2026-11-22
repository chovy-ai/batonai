# 智能体记忆数据

`IAgentMemoryDataService` 封装 AgentMemoryService 的十一个 RPC。记忆列表返回摘要，读取条目和回收站、写入文档返回含完整 Markdown 文档的条目。文档和路径由 daemon 解析和校验。编辑时将 RFC 3339 版本原样转回 protobuf 时间戳，保留纳秒精度。省略版本表示覆盖。

读操作可取消。服务无状态，调用可以并发。请求错误原样传播，载荷解析失败抛出 `AgentMemoryDataError`。
