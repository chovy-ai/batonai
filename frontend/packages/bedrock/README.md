# @batonai/bedrock

BatonAI 的基础库：依赖注入、事件、释放、异步任务和调度。

来源：私有仓库 `tutti-lab/web-package` 的 `packages/infra`，提交
`93d17705f44d9ca30c33267a8ff5dd8186393652`。作者 Tutti Lab，源包声明 MIT；复制授权已由项目所有者确认。
保留基础模块与测试；DI 迁移为 `static deps` 和类型化注册表。React 通过 `@batonai/bedrock/di/react` 单独导入。

```ts
import { createServiceId, ServiceRegistry } from '@batonai/bedrock/di';
```

详见 [架构方案](../../../docs/architecture.md#74-tsbedrockvs-code-风格的依赖注入)。
