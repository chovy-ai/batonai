# 创建智能体的草稿

`IAgentDraftDataService` 用创建标签的 key 同步读写草稿。每个草稿记录第 1 或第 2 步、选中的 Provider、字段输入、技能，以及复制时保留的暂停状态和禁用的 Provider 技能。每次写入完整替换草稿。创建成功或用户确认放弃时删除草稿。

未保存的 key 返回 `undefined`。解析和存储错误同步抛给调用方，由 feature 保留当前输入并报告失败。
