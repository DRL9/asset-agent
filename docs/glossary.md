# 名词表

代码标识符 → 名词概念的反查表：在代码中看到左侧标识符，即对应右侧概念。只收**系统级概念**（跨模块的接口、平台服务与运行时机制）；模块内部标识符不进表。标注（v1.1.2 落地）的为该 feature 的预定形态，落地后去掉标注。

| 代码标识符 | 名词 |
| --- | --- |
| `packages/plugin-runtime` | 插件运行时 |
| `createRuntime()` | 插件运行时入口（v1.1.2 落地） |
| `Plugin` | 插件接口（v1.1.2 落地） |
| `Context` | 上下文（插件激活时拿到的操作句柄）（v1.1.2 落地） |
| `activate(ctx)` | 激活 |
| `release()` | 释放 |
| `dependencies` | 依赖声明（v1.1.2 落地） |
| 服务名常量（如 `"provider"`） | 服务名（v1.1.2 落地） |
| `required: true` / `required: false` | 必需插件 / 可选插件（装配清单标记，v1.1.2 落地） |
| `apps/server` | 宿主（v1.1.2 的装配入口） |
| `apps/server` 装配入口中的插件数组 | 装配清单（v1.1.2 落地） |
| `plugins/provider-openai` | 提供商插件（v1.1.2 落地） |
| `ProviderService` | 提供商扩展点（服务契约）（v1.1.2 落地） |
| `HttpService` | 平台能力服务 · HTTP 接入（v1.1.2 落地） |
| `ConfigStoreService` | 平台能力服务 · 配置存储（v1.1.2 落地） |
