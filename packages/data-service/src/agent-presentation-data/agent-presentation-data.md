# 智能体和技能列表显示设置

`IAgentPresentationDataService` 同步读写渲染进程本地的列表范围、排序、可见列和筛选。智能体和技能各用一个版本化存储键。每次写入完整替换该列表的设置。搜索词只存在于 feature model。

没有保存值时返回 `undefined`。解析和存储错误同步抛给调用方。
