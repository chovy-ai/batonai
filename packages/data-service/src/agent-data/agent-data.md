# 智能体数据

`IAgentDataService` 为 AgentService 的六个 RPC 提供同名方法。列表以 `archived` 参数分开读取。读操作可取消，写操作传入创建值或只包含变更字段的补丁。环境变量、自定义参数、MCP 和开场建议按组提交。省略保留现值，空组清空现值。

Connect 客户端解码 protobuf 字段，mapper 用 Zod 校验并将时间戳转为 RFC 3339 字符串。环境变量键和 MCP 服务名称由用户定义。请求错误原样传播，载荷解析失败抛出 `AgentDataError`。服务无状态，调用可以并发。
