# 架构设计

当前处于 V1 工程初始化阶段。采用本地优先、支持私有服务部署的架构，由跨平台 TypeScript Agent Core 承担研究任务执行，由 Plugin Runtime 负责应用服务装配及插件生命周期。

## 1. 总体架构

```mermaid
flowchart TD
    GUI[桌面 / 移动 APP] --> Client[统一 Agent 接口]
    CLI[CLI] --> Client
    Web[Web GUI] --> Client
    Future[其他客户端] --> Client

    Client -->|APP 或 CLI 本地调用| Local[本地 Runtime 入口]
    Client -->|HTTP / SSE| Server[Agent Server]
    Server --> Hosted[服务 Runtime 入口]

    Local --> Runtime[Plugin Runtime / Context]
    Hosted --> Runtime

    Runtime -->|激活| Plugins[plugins/]
    Plugins -->|装配与注册| Core[共享 Agent Core]
    Plugins -->|装配与注册| Models[Model Provider 接口]
    Plugins -->|装配与注册| Tools[Tool Registry / Execution Pipeline]
    Plugins -->|装配与注册| Storage[Session Store Provider]
    Core -->|使用接口| Models
    Core -->|调用工具| Tools
    Core --> Session[Session 事件与状态投影]
    Models --> LLM[用户配置的模型 API]
    Tools --> Research[内置金融能力]
    Tools --> MCP[私有 API / MCP / 研究插件]
    Session --> Storage
    Session -.->|会话状态与事件| Client
```

本地和服务端入口分别创建自己的 Plugin Runtime 实例，复用同一套运行时和 Agent Core 代码。Agent Core 负责研究任务的执行过程，模型及工具层提供推理和能力调用，客户端负责输入、流式输出与交互。

### 核心边界

- Agent Core 使用平台无关的 TypeScript，能够在 Node.js 与 APP 的 WebView 环境中运行。通过接口注入网络、文件、存储、系统能力及工具实现。
- Agent Core 的执行、消息、工具编排与事件机制独立于 React、Tauri、HTTP 服务和具体数据库。
- Plugin Runtime 负责 Context、Service、Plugin 装配及生命周期管理。共享能力实现位于 `packages/`，项目内 Plugin 的装配入口统一位于 `plugins/`，通过 Context 注册并管理服务。
- Session 以有序的追加式事件日志记录研究过程，根据事件投影出会话历史和运行状态。工具调用经过统一执行流水线，并将最终结果记录到 Session。
- 客户端通过统一 Agent 接口访问会话、运行任务和订阅事件。本地采用直接调用的适配器，远程采用 Agent Server API 的适配器。
- Web GUI 是 Agent Server 的交互入口，由服务执行 Agent Loop、持久化及工具调用。
- Python 适用于专业金融计算及现有数据工具，通过可选的 API 或 MCP 接入。基础 APP 通过 TypeScript 内置 Agent 和工具独立运行。

### Plugin Runtime 与 Agent Runtime

Plugin Runtime 是参考 Cordis 思想设计的轻量应用装配层，Agent Runtime 是由 Agent Core 提供的研究任务执行能力。由 Plugin Runtime 激活 Agent Plugin 及其依赖，领域模块使用明确的接口及依赖。服务注册、Context 的作用域、启动依赖和资源释放见 [Plugin Runtime 设计](runtime.md)。

## 2. 运行与部署方式

| 方式 | Runtime 所在位置 | 交互入口 | 数据位置 |
| --- | --- | --- | --- |
| APP 独立运行 | 安装包内，随 APP 启动 | 桌面或移动 GUI | 当前设备的应用数据目录 |
| CLI 本地运行 | CLI 进程 | 终端 | 当前运行环境 |
| Web 本地部署 | 用户电脑上的 Agent Server | 浏览器 | 用户电脑 |
| 私有服务部署 | 用户电脑、NAS 或自有服务器上的 Agent Server | Web、APP、CLI | 用户管理的服务环境 |

APP 和 CLI 支持配置两个运行方式。本地方式启动内置 Plugin Runtime 并装配 Agent 服务，用户选择模型配置后即可运行。连接私有服务时客户端配置 Agent Server 地址和服务认证信息，由服务端的 Plugin Runtime 管理实际模型、工具和数据。

Agent Server 可部署于本机或可访问的私有网络。Web GUI 可由 Agent Server 提供静态资源及接口，默认使用同源访问。模型凭据保存在 Runtime 所在侧。

不同 Runtime 实例拥有各自的数据。多设备连接同一个 Agent Server 时可访问同一份会话和任务数据，独立本地实例之间的数据迁移或同步作为后续能力评估。客户端的关闭、移动端后台限制或连接中断由对应运行环境处理。

## 3. 技术选型

| 模块 | 选型方向 |
| --- | --- |
| 核心语言 | TypeScript，面向 Node.js 和 WebView 的共享代码 |
| 项目组织 | pnpm Workspace，包含客户端、共享软件包及服务 |
| Plugin Runtime | 自主实现轻量 Context、Service 注册、Plugin 装配与生命周期管理 |
| 本地 Agent Runtime | 直接调用模型 API，自主实现 Agent Loop |
| Web GUI | React + TypeScript + Vite，作为共享 GUI 和 Agent Server 的浏览器交互层 |
| 原生 GUI | Tauri 2，覆盖 macOS、Windows、Linux、Android、iOS，复用 React GUI |
| 原生系统能力 | Tauri 插件及必要的 Rust、Swift、Kotlin 适配 |
| CLI / TUI | TypeScript + Node.js 24 |
| Agent Server | TypeScript + Node.js 24 |
| 网络接口 | HTTP API + SSE 运行事件流 |
| 会话存储 | 追加式 Session 事件日志，通过 Session Store 接口接入本地存储，SQLite 为初步方案 |
| 凭据存储 | 平台安全存储或私有服务端配置 |
| 金融研究 | 通用能力优先采用 TypeScript；专业计算通过 Python、已有服务、MCP 复用 |
| Agent 框架 | V1 自主实现核心机制，后续按需求评估 LangChain.js、LangGraph.js 等框架 |

模型供应商和模型 SDK、具体 HTTP 框架、组件库和存储实现等在对应迭代确定。V1 优先探索一个支持 Tool Calling 和流式输出的可配置模型接口。

引入 TypeScript 第三方依赖时，需要针对实际运行环境验证包的兼容性。Node.js 依赖和原生系统能力集中在对应适配层。

### 开发环境

根目录使用 Node.js 24 和 pnpm 11.5.3 管理工作区及 JS 依赖，Tauri 原生工程使用 Rust 1.92 或更高版本，以及 rustfmt 和 Clippy。macOS 开发需安装 Xcode Command Line Tools。

从仓库根目录执行以下命令。

| 命令 | 用途 |
| --- | --- |
| `pnpm install` | 安装工作区依赖 |
| `pnpm dev:desktop` | 启动桌面客户端和 Vite 开发服务器 |
| `pnpm dev:web` | 在浏览器中开发共享 GUI |
| `pnpm typecheck` | 检查工作区 TypeScript 类型 |
| `pnpm test` | 运行工作区单元测试 |
| `pnpm format` | 格式化工作区代码 |
| `pnpm check` | 运行各模块的格式检查、静态检查、类型检查和单元测试 |
| `pnpm build:web` | 构建共享 GUI |
| `pnpm build:desktop` | 构建当前平台的原生应用与安装包 |
| `pnpm build:desktop --bundles app` | macOS 仅生成 `.app` 应用 |

桌面端开发与 Web 开发共用 `127.0.0.1:1420` 的 Vite 开发服务，每次使用其中一个开发命令。原生应用的生产构建由 Tauri 调用 Vite 编译共享 GUI，并将 `apps/web/dist/` 随原生应用打包。

## 4. 模块职责与依赖

| 目录 | 职责 |
| --- | --- |
| `apps/web/` | 共享 React GUI、浏览器接入和 Web 构建，消费 Agent 事件及结构化结果。 |
| `apps/native/` | Tauri APP 打包、启动、平台配置和本地/服务运行方式的选择，通过 Plugin Runtime 装配本地能力并复用共享 GUI。 |
| `apps/cli/` | 交互式终端及非交互式任务入口，支持装配本地 Plugin Runtime 或连接 Agent Server。 |
| `apps/server/` | 装配服务端 Plugin Runtime，将 Agent 服务及运行状态通过 HTTP/SSE 暴露，提供 Web GUI 资源和访问控制。 |
| `packages/plugin-runtime/` | 通用运行时装配能力，包含 Context、Service 注册、Plugin 依赖校验、激活及资源释放。 |
| `packages/agent-core/` | Agent Loop、Session 事件协议与投影、Session Store 接口、运行状态与终止条件；后续扩展上下文、记忆和任务编排。 |
| `packages/model-providers/` | Model Provider 接口、模型配置、请求响应映射、流式输出、工具调用协议与不同供应商的适配。 |
| `packages/tools/` | Tool Registry、工具定义、统一 Tool Execution Pipeline 及后续的 MCP 工具接入。 |
| `packages/research/` | TypeScript 实现的共享金融领域模型、通用计算、数据适配及研究工具实现。 |
| `packages/platform/` | Session Store 及凭据、文件、网络、系统能力等平台 Provider 的实现，区分 Node.js 与原生 APP。 |
| `packages/client-sdk/` | 统一 Agent 客户端接口、本地调用与远程 HTTP/SSE 适配、客户端事件处理。 |
| `plugins/` | 项目内 Plugin 装配入口及按能力组织的复杂插件，包含 Agent、模型、Session、工具、平台能力，以及可选的 Python MCP/API 服务、Skills 和交互资源。 |
| `tests/` | 跨模块集成、多端协议及完整研究流程验证。 |

### Package 与 Plugin 的职责边界

Package 负责定义能力接口、提供可独立使用和复用的实现；Plugin 负责将能力接入 Runtime。对应 `packages/` 和 `plugins/` 两个目录。轻量装配入口可直接使用文件，复杂插件按能力建立子目录，允许包含插件自身特有的领域实现。跨插件共享的能力应由对应 Package 提供。

```mermaid
flowchart TD
    Apps[apps/ 应用入口] --> Plugins[plugins/ 项目插件]
    Apps --> Runtime[packages/plugin-runtime/]
    Plugins --> Runtime
    Plugins --> Packages[packages/ 可复用能力]
    Apps --> SDK[packages/client-sdk/]
```

依赖由应用入口指向 Plugin 及共享 Package，由 Plugin 指向所需 Package。Package 之间按相应能力接口依赖。Plugin 的装配入口负责声明依赖、构造服务、注册能力和资源清理，Agent Loop、模型适配、工具执行、数据计算等共享实现由相应 Package 提供。具体插件入口示例见 [Plugin Runtime 设计](runtime.md#3-plugin-装配)。

例如 `packages/agent-core/` 提供 Agent 接口及执行能力，`plugins/agent.ts` 将其装配为 Agent Service；`packages/model-providers/` 提供模型接口及适配实现，`plugins/model.ts` 根据运行配置选择 Provider 并注册模型服务。

### Provider 接口与能力组织

参考 DeepSeek Harness 的 Definition、Provider、Consumer 三种角色组织可替换能力。

| 角色 | 职责 | 示例 |
| --- | --- | --- |
| Definition | 由能力所属模块定义接口及输入输出语义 | Model Provider、Session Store、Market Data Provider |
| Provider | 实现接口并处理具体运行环境或外部协议 | 模型供应商适配器、SQLite 存储、AkShare 数据适配器 |
| Consumer | 通过接口使用能力，保持业务逻辑独立 | Agent Loop、Session、金融研究工具 |

```mermaid
flowchart LR
    Consumer[Agent Loop / 研究工具] --> Definition[能力接口]
    Provider[具体 Provider] -->|实现| Definition
    Entry[运行入口] -->|选择 Plugin| Runtime[Plugin Runtime / Context]
    Runtime -->|装配| Provider
    Runtime -->|通过 Plugin 注入接口实现| Consumer
```

V1 使用 TypeScript 接口与 `plugins/` 中显式选择的项目 Plugin 列表。运行入口根据本地或服务运行环境选择 Provider，由 Plugin Runtime 校验依赖、装配服务并管理释放。Plugin 从 Context 解析依赖，再通过显式参数构造 Agent Core 等共享领域模块。需要多个模型或金融数据来源时，由对应能力模块维护可用 Provider 的选择和路由逻辑。

在本仓库新增的专业 Python 分析能力放在 `plugins/<plugin-name>/`，采用独立的 Python 项目结构与依赖管理，通过本地或私有 MCP/API 暴露工具。已有独立金融分析项目可以保持原有部署方式，由 Asset Agent 接入其接口。示例见 [工具与插件设计](plugins.md)。

统一金融数据能力规划在 `plugins/market-data/`。以 Provider 适配 AkShare、已有数据库及后续其他数据源，通过标准化及数据融合得到统一数据模型，供各研究插件与 Agent 的数据工具复用。数据来源和融合依据随结果保留。

## 5. 基于事件的 Session

Session 是一次持续研究会话的状态来源。每次用户请求启动一个 Turn，一次模型调用及其工具处理构成一个 Step，Turn 可以包含多个 Step。V1 每个 Session 按顺序执行一个活跃 Turn，并依次处理工具调用。

```mermaid
flowchart LR
    Runtime[Agent Runtime] -->|追加事件| Log[Session Event Log]
    Log --> Store[Session Store Provider]
    Log --> Project[Session Projection]
    Project -->|模型可见历史| Runtime
    Project -->|会话与运行状态| Client[Agent Client]
    Runtime -.->|实时文本及进度| Client
```

Session 区分两类事件。

| 类型 | 用途 | 示例 |
| --- | --- | --- |
| 持久会话事件 | 记录已发生的会话事实，用于重建消息历史、研究过程和运行状态 | `user/message`、`assistant/message`、`tool/call`、`tool/result`、`turn/end` |
| 实时运行事件 | 反馈当前执行进度，供 GUI、CLI 与远程客户端即时消费 | `assistant/delta`、`tool/progress` |

首期的持久会话事件范围保持最小，具体字段随 V1 的协议实现确定。

| 事件 | 记录内容 |
| --- | --- |
| `session/created` | 会话创建信息及会话标识 |
| `turn/start`、`turn/end` | 运行边界及最终状态，如完成、失败或取消 |
| `user/message` | 已接收的用户消息 |
| `step/start`、`step/end` | 模型推理步骤的边界和处理状态 |
| `model/request` | 模型标识、非敏感请求配置，以及重建实际模型输入所需的消息引用、上下文和工具定义 |
| `assistant/message` | 已确认的完整模型回复及其工具调用声明 |
| `tool/call`、`tool/result` | 工具执行请求与最终成功、错误、取消或结果未知等状态，以调用标识关联 |

持久事件包含 Session 标识、会话内递增序号、事件类型、记录时间及相应的 Turn、Step、工具调用标识。同一 Session 的事件顺序追加。Session Store 通过简单的追加和有序读取接口提供存储能力，内存实现用于早期验证，真实使用场景采用本地持久化实现。

- Agent Core 负责写入会话事件，Session Projection 是从已提交事件计算消息历史及运行状态的纯逻辑。重放事件可以恢复已提交的会话事实，模型请求和工具执行只由实时 Runtime 发起。
- 模型可见信息应能由本地 Session 日志重建，既有历史通过事件引用复用，额外提示词、工具定义和实际发送的上下文保留必要内容。敏感数据筛选及脱敏在构建请求前完成，模型凭据等认证信息禁止写入事件。
- 工具调用在执行前写入 `tool/call`，结束后写入对应的 `tool/result`。持久事件提交成功后再通知 Client，模型后续请求从已提交结果组装。事件写入失败时停止依赖该事件的后续执行，未提交结果的调用保留为待核实状态。
- 流式文本增量作为实时事件用于临时展示，`assistant/message` 提交后由完整消息替换临时内容。客户端重新加载时根据持久事件恢复已提交状态。
- 读取未完整结束的 Turn 时，应从事件判断中断状态及可能未完成的调用。会话重放本身保持只读，实际断点续跑、事件增量回补与长期记忆在后续版本完善。

初期采用追加式日志与简单状态投影，待持久化日志规模、并发与恢复需求增长时再考虑快照、增量投影和事件迁移策略。

## 6. Agent 接口与运行事件

统一 Agent 接口连接客户端和 Runtime，支持以下基本操作。

- 会话的新建、查询及研究消息提交。
- 运行任务的启动、状态查询、取消及后续人工干预。
- 已提交会话状态的读取及运行事件订阅，包括文本增量、工具调用、结果、错误、进度与结束。
- 模型配置、启用的工具及平台可用能力的查询。

本地模式通过函数调用及异步事件供客户端使用。服务模式将同一语义映射为 HTTP 请求和 SSE 事件流。两种客户端适配共享 Session 投影及持久事件、实时事件的语义。V1 支持读取已提交状态和实时运行反馈，客户端利用事件序号识别重复或缺失记录，连接恢复后重新读取已提交状态即可。后续再扩展按事件序号增量回补和任务断点恢复。

具体 API 路径、消息结构及事件版本在 V1 实现前设计，尽量保持客户端兼容。断流与任务终止有独立语义，服务器端长任务可以按策略继续执行或等待恢复连接。

## 7. V1 Agent Loop

```mermaid
sequenceDiagram
    actor User as 用户
    participant Client as Agent Client
    participant Agent as Agent Runtime
    participant Session as Session Event Log
    participant Model as 模型适配器
    participant Tool as 工具执行器
    User->>Client: 提出研究任务
    Client->>Agent: 启动运行
    Agent->>Session: 追加 turn/start 和 user/message
    loop 直至完成或达到终止条件
        Agent->>Session: 追加 step/start 和 model/request
        Agent->>Model: 发送消息与可用工具定义
        Model-->>Agent: 文本增量及模型回复
        Agent-->>Client: 发出实时文本增量
        Agent->>Session: 追加 assistant/message
        loop 逐个处理完整工具调用
            Agent->>Session: 追加 tool/call
            Agent->>Tool: Pre-execute → Execute → Post-execute
            Tool-->>Agent: 统一的工具结果或错误
            Agent->>Session: 追加 tool/result
        end
        Agent->>Session: 追加 step/end
        Agent->>Agent: 基于 Session 投影组装下一步或结束
    end
    Agent->>Session: 追加 turn/end
    Agent-->>Client: 通知最终会话状态
```

时序图展示正常执行主路径。各阶段异常或取消时记录对应的 Step、Turn 及工具结果，保留足够的失败信息；未成功接收到完整模型回复时按实际状态结束本次步骤。运行时还需处理调用参数、消息顺序、执行限制，并保留必要的耗时、调用次数和模型用量信息。

工具的发现、注册和插件设计见 [工具与插件](plugins.md)。

## 8. 数据与隐私边界

- 用户配置模型 API 的地址、认证信息和模型标识。独立 APP 可在设备上完成配置、Agent 执行和会话存储。
- 会话、记忆、任务状态、数据文件、金融工具及研究计算由所选 Runtime 环境管理。
- 默认仅发送模型推理所需的上下文到用户配置的模型服务。第三方工具、云存储、远程追踪、托管文件检索等外部能力必须满足用户的数据控制要求，并由用户主动选择。
- 模型提供商可能处理或留存请求中的内容。模型适配器与工具应支持选择必要上下文、数据脱敏和避免不必要的数据外传。
- API Key、数据库凭据等敏感信息由 Runtime 的安全存储或服务器环境配置管理。Web 接入时由 Agent Server 负责模型认证。配置、日志与测试数据须避免泄露凭据和私人金融数据。
- 私有远程部署按使用场景通过受控网络或安全的服务端点访问，保留独立服务认证及访问控制。
- 研究工具优先返回结构化数据，携带资产标识、来源、报告期或行情时间、币种、单位、计算口径和关键计算依据。
- 基础研究采用用户导入或用户配置的数据源。未接入真实数据源时明确反映数据能力及缺失情况。

## 9. 演进约定

V1 验证 Plugin Runtime、Provider 接口、基于事件的 Session、工具执行流水线和核心 Agent Loop，随后通过统一接口建立 CLI、Web GUI、桌面与移动客户端。V2 引入多数据 Provider、Skills、MCP 与插件管理，V3 扩展长期记忆、事件回补与跨端任务，V4 探索自动化及多 Agent 协作。

设计借鉴 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 与 [Cordis](https://github.com/cordiverse/cordis) 的运行时装配、能力接口组织、Session 事件日志和工具执行流水线思想。初期通过轻量 Plugin Runtime 管理静态装配与资源清理，使用单一会话事件日志和固定工具执行阶段落实核心机制。动态插件安装、服务作用域、热加载等能力随实际产品需求演进。重要选型在实际开发时记录选择依据、验证情况和影响。
