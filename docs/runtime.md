# Plugin Runtime（插件运行时）

Plugin Runtime 是 Asset Agent 的共享应用装配和生命周期管理模块，代码位于 `packages/plugin-runtime/`。名称反映它承载插件、解析服务依赖并管理运行资源的职责。

本地 APP、CLI 与 Agent Server 通过同一套 Plugin Runtime 装配所需服务。Agent Core 负责 Agent Loop、Session 和研究任务的执行，Plugin Runtime 负责让这些服务及其扩展在对应运行环境中可用。

`packages/plugin-runtime/` 保持通用且平台无关。共享能力的接口与可复用实现位于对应的 `packages/` 模块，项目内 Plugin 位于 `plugins/`，负责将能力装配接入 Runtime。插件特有的领域实现可以随插件组织。应用入口负责选择待激活的 Plugin 及运行环境配置。

设计参考 [Cordis](https://github.com/cordiverse/cordis) 的 Context、Service、Plugin 与可释放资源思想，自主实现当前产品需要的最小运行时能力。

## 1. 核心概念

| 概念 | 职责 |
| --- | --- |
| Plugin Runtime | 管理根 Context、插件注册与激活、依赖校验、运行状态及按序关闭。 |
| Context | 提供作用域内的 Service 注册、查找与生命周期资源管理。 |
| Service | 通过稳定的 TypeScript 接口公开一项能力，例如 Agent、模型调用、Session Store 和工具注册。 |
| Provider | Service 的具体实现，包括不同运行环境或数据供应商的适配器。 |
| Plugin | 装配 Service、Provider、工具或其他扩展的单元，声明依赖并管理自身的资源。 |

```mermaid
flowchart TD
    Entry[APP / CLI / Agent Server] -->|创建、启动及关闭| Runtime[Plugin Runtime]
    Runtime --> Context[根 Context]
    Runtime --> Plugins[Plugin 激活与释放]
    Plugins -->|注册与清理| Context
    Context --> Agent[Agent Service]
    Context --> Model[Model Service / Provider]
    Context --> Store[Session Store]
    Context --> Tools[Tool Registry / Executor]
    Context --> Platform[Platform Services]
    Agent -->|使用服务接口| Model
    Agent -->|使用服务接口| Store
    Agent -->|使用服务接口| Tools
```

## 2. Context 与 Service

一个本地或服务端运行实例拥有一个根 Context。Context 使用具备类型约束的服务标识管理 Service 实例，插件通过声明的依赖获取所需 Service。具体标识、接口及方法签名在实现时确定。

Runtime Context 用于组织服务与资源作用域。大模型推理所需的消息与上下文继续由 Agent Core 基于 Session 及研究任务组装，独立于 Runtime Context 管理。

- 根 Context 持有应用级共享服务。Plugin 激活时获得自己的 Context 视图及资源所有权，用于记录其注册的服务、工具、监听器、连接及其他需要释放的资源。
- 子 Context 可以继承上级服务，按需要管理局部服务及资源。Session、子 Agent 等需要独立服务配置时再引入相应的作用域，作用域释放时由其所有者释放资源。初期只需根 Context 和插件所有权管理。
- 同一作用域内服务标识唯一，重复注册和缺失依赖应明确报告。一个服务需要多个具体 Provider 时，由该服务负责注册、选择和路由这些实现。
- Service 接口仍由相应能力模块定义，Provider 实现该接口。Plugin 从 Context 获取依赖并显式构造领域模块；Agent Loop、Session 投影及金融计算等核心逻辑通过接口接收依赖，保持独立于 Context。
- Context 的作用域用于组织服务可见性和生命周期。对于存在信任边界的外部插件，独立进程、MCP 连接及权限检查继续由相应执行环境负责。

## 3. Plugin 装配

Plugin 是运行时组合单元。首期 Plugin 需要有稳定的标识、声明所需的 Service，并在激活时注册自身服务、工具或其他能力，同时提供相应的清理行为。运行入口根据配置显式选择项目 Plugin 及其 Provider。

一个最小的 Agent 应用可以按下表顺序装配。

| Plugin 入口 | 对应 Package | 提供或注册的能力 | 主要依赖 |
| --- | --- | --- | --- |
| `platform.ts` | `packages/platform/` | 网络、文件、凭据及平台能力 | 对应平台实现 |
| `model.ts` | `packages/model-providers/` | 模型服务与已配置的 Model Provider | 网络、凭据服务 |
| `session.ts` | `packages/agent-core/`、`packages/platform/` | Session Store | 本地存储实现 |
| `tools.ts` | `packages/tools/` | Tool Registry 与 Tool Executor | 相应工具所需能力 |
| `research.ts`（可选） | `packages/research/` | 内置研究工具 | Tool Registry 及所需金融能力 |
| `agent.ts` | `packages/agent-core/` | 供客户端使用的 Agent Service | 模型、Session Store、工具服务 |

项目 Plugin 直接放在 `plugins/` 下，轻量装配入口使用普通 TypeScript 文件，复杂领域能力采用独立子目录。首期静态选择项目内插件，未来接入第三方插件时再按实际安装和分发需求管理其来源。

```text
plugins/
├── platform.ts
├── model.ts
├── session.ts
├── tools.ts
├── research.ts
├── agent.ts
├── market-data/            # 可选的独立金融数据插件
└── stock-research/         # 可选的独立研究插件
```

该目录为后续实现示例。例如 `plugins/agent.ts` 从 Context 解析依赖，以显式参数构造 `packages/agent-core/` 提供的 Agent 实例，并注册 Agent Service 及关闭所需的清理行为。共享的 Agent 执行逻辑保留在 Package，可脱离 Plugin Runtime 单独测试使用。其他 Plugin 遵循相同的组织方式。

V1 的应用入口显式选择 `plugins/` 中适用的 Plugin 并按顺序激活，激活前确认依赖就绪即可。Plugin 根据应用配置装配对应 Provider，动态插件发现、自动依赖排序、运行时更换 Provider、配置更新和热加载随实际需求逐步演进。

V2 计划中的 Plugin Manager 负责插件的描述、发现、配置、安装及启用选择，并委托 Plugin Runtime 执行激活与释放。MCP/API 插件在 Runtime 中注册相应的连接适配器，外部服务本身可以保持独立部署。

## 4. 生命周期

```mermaid
flowchart TD
    A[注册 Plugin] --> B[检查服务依赖]
    B -->|依赖就绪| C[激活 Plugin]
    B -->|依赖缺失或重复注册| E[清理本次已获取的资源]
    C -->|成功| D[Active]
    C -->|失败| E
    E --> F
    D --> G[停止接受新的相关工作]
    G --> H[等待或取消在途执行]
    H --> I[逆序释放资源与注册项]
    I --> J[Disposed]
    F[报告启动失败]
```

| 阶段 | 行为 |
| --- | --- |
| 注册 | 登记 Plugin 标识、服务依赖及激活入口。 |
| 激活 | 按装配顺序校验依赖，由 Context 记录服务、工具及资源的注册所有权。激活完成后能力才可供后续插件及客户端使用。 |
| 运行 | Service 按契约工作，Agent 通过能力接口使用已注册工具和 Provider。 |
| 释放 | 停止接收新的相关调用，等待或取消正在执行的工作，依次释放资源并撤销注册。 |

- 在资源取得时登记清理行为，每个服务、工具和监听器注册拥有明确的释放入口。插件正常关闭与部分激活失败使用同一套资源管理机制。
- Runtime 启动失败时应释放本次已激活的插件及失败插件已获取的资源，并反馈原始错误和必要的清理错误。
- Runtime 关闭时，按插件激活的逆序释放。Agent 服务可先完成任务取消、会话事件写入与清理，再释放其依赖的模型及存储服务。资源释放应等待实际完成，清理单项失败时继续处理其余资源，并如实反映关闭失败。
- 同一插件实例的激活、释放调用保持状态一致，避免重复注册和重复清理。未来单独禁用插件时，先处理依赖该插件的其他组件及在途调用。
- 对外部传入或共享的服务，仅释放当前 Runtime 拥有的连接、订阅等资源。由用户独立部署的服务继续由其部署环境管理。

## 5. 与 Agent Core 的关系

| 模块 | 负责内容 |
| --- | --- |
| Plugin Runtime | 组装服务、插件及其生命周期，管理进程内资源。 |
| Agent Core | 管理 Agent Loop、会话事件、Turn/Step、模型调用与工具执行流程。 |
| Tool Registry / Executor | 提供可用工具的定义和执行流水线，注册项随插件生命周期释放。 |
| Client SDK | 将 Agent 接口映射为本地调用或远程 HTTP/SSE。 |

Runtime 的活跃服务和插件实例属于当前运行进程。Session 的持久事件日志属于研究任务数据，由 Agent Core 通过 Session Store 管理。重建会话历史使用既有的 Session 投影逻辑，运行时装配和会话数据恢复各自管理。

初期通过显式依赖、服务方法和 Runtime 状态表达装配过程。需要观察插件启用、失败、卸载等状态时可以增加类型化生命周期通知。Agent 的持久会话事件和实时执行事件沿用 [架构设计](architecture.md#5-基于事件的-session) 中的语义。

## 6. 演进范围

- V1：完成最小 Plugin Runtime、根 Context、Service 注册与查找、静态 Plugin 装配、依赖校验、资源清理及失败回滚，使用现有 Provider 和 Agent 核心能力验证整个生命周期。
- V2：在相同生命周期约定上扩展 MCP、Skills、研究插件的配置与启用管理，按需增加局部 Context。
- 后续根据多 Agent、插件生态与运行需求扩展服务作用域、依赖解析、插件版本管理、隔离与配置热更新。

具体迭代任务与验收条件见 [迭代路线](roadmap.md)。
