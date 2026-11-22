# 技能数据

`ISkillDataService` 读取、创建、修改和删除技能，管理智能体的技能分配和启停，并查询 Provider 自带的技能。带 `files` 的补丁整组替换附属文件，`content` 是 `SKILL.md` 的正文。分配方法返回更新后的智能体。

服务无状态，调用可以并发。请求错误原样传播，载荷解析失败抛出 `SkillDataError`。
