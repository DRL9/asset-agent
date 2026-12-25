# 名词表

代码标识符 → 名词概念的反查表：在代码中看到左侧标识符，即对应右侧概念。只收**系统级概念**（跨模块的接口、平台服务与运行时机制）；模块内部标识符不进表。新概念随代码同步登记。

| 代码标识符 | 名词 |
| --- | --- |
| `packages/plugin-runtime` | 插件运行时 |
| `createRuntime()` | 插件运行时入口 |
| `Plugin` | 插件接口 |
| `Context` | 上下文（插件激活时拿到的操作句柄） |
| `activate(context)` | 激活 |
| `release()` | 释放 |
| `dependencies` | 依赖声明 |
| 服务名常量（`"http"`、`"config-store"`）与提供商前缀 `provider:<id>` | 服务名 |
| `required: true` / `required: false` | 必需插件 / 可选插件（装配清单标记） |
| `apps/server` | 宿主（装配入口） |
| `createAssembly()`（apps/server 装配入口） | 装配清单 |
| `plugins/provider-openai` | 提供商插件 |
| `packages/model-providers` | 提供商扩展点契约 |
| `packages/platform` | 平台能力服务的契约与 Node 实现 |
| `ProviderService` | 提供商扩展点（服务契约） |
| `PROVIDER_SERVICE_PREFIX` / `providerServiceId()` | 提供商服务名（`provider:<id>` 前缀命名空间的构造） |
| `listServices()` | 服务枚举（按前缀发现同类服务） |
| `HttpService` | 平台能力服务 · HTTP 接入 |
| `ConfigStoreService` | 平台能力服务 · 配置存储 |
| `StartupError` | 必需插件失败的聚合报告错误 |
| `StartupReport` | 启动报告（激活清单＋跳过项与原因） |
