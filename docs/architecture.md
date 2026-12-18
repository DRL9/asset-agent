# 架构设计

当前处于 V0 骨架阶段。采用本地优先、支持私有服务部署的架构，以跨平台 TypeScript Agent Runtime 为核心。

## 1. 总体架构

```mermaid
flowchart TD
    GUI[桌面 / 移动 APP] --> Client[统一 Agent 接口]
    CLI[CLI] --> Client
    Web[Web GUI] --> Client
    Future[其他客户端] --> Client

    Client -->|APP 或 CLI 本地调用| Local[内置 Agent Runtime]
    Client -->|HTTP / SSE| Server[Agent Server]
    Server --> Hosted[服务中的 Agent Runtime]

    Local --> Core[共享 Agent Core]
    Hosted --> Core

    Core --> Models[Model Providers]
    Core --> Tools[Tool Registry / Executor]
    Core --> State[会话 / 任务 / 记忆]
    Models --> LLM[用户配置的模型 API]
    Tools --> Research[内置金融能力]
    Tools --> MCP[私有 API / MCP / 研究插件]
    State --> Storage[运行环境的数据存储]
```

两个 Runtime 入口复用同一个 Agent Core 代码库。Agent Core 负责研究任务的执行过程，模型及工具层提供推理和能力调用，客户端负责输入、流式输出与交互。

### 核心边界

- Agent Core 使用平台无关的 TypeScript，能够在 Node.js 与 APP 的 WebView 环境中运行。通过接口注入网络、文件、存储、系统能力及工具实现。
- Agent Core 的执行、消息、工具编排与事件机制独立于 React、Tauri、HTTP 服务和具体数据库。
- 客户端通过统一 Agent 接口访问会话、运行任务和订阅事件。本地采用直接调用的适配器，远程采用 Agent Server API 的适配器。
- Web GUI 是 Agent Server 的交互入口，由服务执行 Agent Loop、持久化及工具调用。
- Python 适用于专业金融计算及现有数据工具，通过可选的 API 或 MCP 接入。基础 APP 通过 TypeScript 内置 Agent 和工具独立运行。

## 2. 运行与部署方式

| 方式 | Runtime 所在位置 | 交互入口 | 数据位置 |
| --- | --- | --- | --- |
| APP 独立运行 | 安装包内，随 APP 启动 | 桌面或移动 GUI | 当前设备的应用数据目录 |
| CLI 本地运行 | CLI 进程 | 终端 | 当前运行环境 |
| Web 本地部署 | 用户电脑上的 Agent Server | 浏览器 | 用户电脑 |
| 私有服务部署 | 用户电脑、NAS 或自有服务器上的 Agent Server | Web、APP、CLI | 用户管理的服务环境 |

App 和 CLI 支持配置两个运行方式。本地方式选择模型配置并运行内置 Agent；连接服务时配置 Agent Server 地址和服务认证信息，由服务管理实际模型、工具和数据。

Agent Server 可部署于本机或可访问的私有网络。Web GUI 可由 Agent Server 提供静态资源及接口，默认使用同源访问。模型凭据保存在 Runtime 所在侧。

不同 Runtime 实例拥有各自的数据。多设备连接同一个 Agent Server 时可访问同一份会话和任务数据，独立本地实例之间的数据迁移或同步作为后续能力评估。客户端的关闭、移动端后台限制或连接中断由对应运行环境处理。

## 3. 技术选型

| 模块 | 选型方向 |
| --- | --- |
| 核心语言 | TypeScript，面向 Node.js 和 WebView 的共享代码 |
| 项目组织 | Monorepo，包含客户端、共享软件包及服务 |
| 本地 Agent Runtime | 直接调用模型 API，自主实现 Agent Loop |
| Web GUI | React + TypeScript，作为 Agent Server 的浏览器交互层 |
| 原生 GUI | Tauri 2，覆盖 macOS、Windows、Linux、Android、iOS，复用 React GUI |
| 原生系统能力 | Tauri 插件及必要的 Rust、Swift、Kotlin 适配 |
| CLI / TUI | TypeScript + Node.js |
| Agent Server | TypeScript + Node.js |
| 网络接口 | HTTP API + SSE 运行事件流 |
| 本地存储 | SQLite 为初步方案，原生凭据使用平台安全存储能力 |
| 金融研究 | 通用能力优先采用 TypeScript；专业计算通过 Python、已有服务、MCP 复用 |
| Agent 框架 | V1 自主实现核心机制，后续按需求评估 LangChain.js、LangGraph.js 等框架 |

模型供应商和模型 SDK、Node.js 版本、Monorepo 工具链、具体 HTTP 框架、组件库和存储实现等在对应迭代确定。V1 优先探索一个支持 Tool Calling 和流式输出的可配置模型接口。

引入 TypeScript 第三方依赖时，需要针对实际运行环境验证包的兼容性。Node.js 依赖和原生系统能力集中在对应适配层。

## 4. 模块职责与依赖

| 目录 | 职责 |
| --- | --- |
| `apps/web/` | 共享 React GUI、浏览器接入和 Web 构建，消费 Agent 事件及结构化结果。 |
| `apps/native/` | Tauri APP 打包、启动、平台配置和本地/服务运行方式的选择，复用共享 GUI。 |
| `apps/cli/` | 交互式终端及非交互式任务入口，支持本地或服务端运行。 |
| `apps/server/` | 将 Agent Runtime 及其运行状态通过 HTTP/SSE 暴露，提供 Web GUI 资源和所需的访问控制。 |
| `packages/agent-core/` | Agent Loop、模型消息、运行状态、终止条件、事件；后续扩展上下文、记忆和任务编排。 |
| `packages/model-providers/` | 模型配置、请求响应映射、流式输出、工具调用协议与不同供应商的适配。 |
| `packages/tools/` | Tool Registry、Tool Executor、工具协议及后续的 MCP/插件运行机制。 |
| `packages/research/` | TypeScript 实现的共享金融领域模型、通用计算、数据适配及内置工具。 |
| `packages/platform/` | 存储、凭据、文件、网络、系统能力等运行环境适配，区分 Node.js 与原生 APP。 |
| `packages/client-sdk/` | 统一 Agent 客户端接口、本地调用与远程 HTTP/SSE 适配、客户端事件处理。 |
| `plugins/` | 按研究领域组织插件，包含可选的独立 Python MCP/API 服务、工具接入配置、Skills 及交互资源。 |
| `tests/` | 跨模块集成、多端协议及完整研究流程验证。 |

Agent Core 依赖模型、工具和状态的接口，由不同入口装配实际实现。Model Providers、Tools、Research 均通过定义明确的接口参与执行。各客户端共享事件与结果语义，根据运行环境装配实现。模块内部结构随功能逐步建立。

在本仓库新增的专业 Python 分析能力放在 `plugins/<plugin-name>/`，采用独立的 Python 项目结构与依赖管理，通过本地或私有 MCP/API 暴露工具。已有独立金融分析项目可以保持原有部署方式，由 Asset Agent 接入其接口。示例见 [工具与插件设计](plugins.md)。

统一金融数据能力规划在 `plugins/market-data/`。以 Provider 适配 AkShare、已有数据库及后续其他数据源，通过标准化及数据融合得到统一数据模型，供各研究插件与 Agent 的数据工具复用。数据来源和融合依据随结果保留。

## 5. Agent 接口与运行事件

统一 Agent 接口连接客户端和 Runtime，支持以下基本操作。

- 会话的新建、查询及研究消息提交。
- 运行任务的启动、状态查询、取消及后续人工干预。
- 任务事件订阅，包括文本增量、工具调用、结果、错误、进度与结束。
- 模型配置、启用的工具及平台可用能力的查询。

本地模式通过函数调用及异步事件供客户端使用。服务模式将同一语义映射为 HTTP 请求和 SSE 事件流。事件携带会话标识、运行标识和必要的顺序信息，工具结果关联调用标识；后续持久化阶段再扩展事件回放和断点恢复。

具体 API 路径、消息结构及事件版本在 V1 实现前设计，尽量保持客户端兼容。断流与任务终止有独立语义，服务器端长任务可以按策略继续执行或等待恢复连接。

## 6. V1 Agent Loop

```mermaid
sequenceDiagram
    actor User as 用户
    participant Client as Agent Client
    participant Agent as Agent Runtime
    participant Model as 模型适配器
    participant Tool as 工具执行器
    User->>Client: 提出研究任务
    Client->>Agent: 启动运行
    loop 直至完成或达到终止条件
        Agent->>Model: 发送消息与可用工具定义
        Model-->>Agent: 文本增量和工具调用信息
        Agent-->>Client: 发出文本增量事件
        alt 模型请求工具
            Agent->>Tool: 校验并执行完整工具调用
            Tool-->>Agent: 工具结果或错误
            Agent->>Agent: 追加工具调用及结果到消息
            Agent-->>Client: 发出工具执行事件
        else 模型完成回复
            Agent-->>Client: 结束事件
        end
    end
```

运行时必须处理完整工具参数、消息顺序、工具异常、模型请求失败、运行限制和用户取消等情况。需要保留必要的运行信息用于本地调试与评估，例如耗时、调用次数和模型用量。

工具的发现、注册和插件设计见 [工具与插件](plugins.md)。

## 7. 数据与隐私边界

- 用户配置模型 API 的地址、认证信息和模型标识。独立 APP 可在设备上完成配置、Agent 执行和会话存储。
- 会话、记忆、任务状态、数据文件、金融工具及研究计算由所选 Runtime 环境管理。
- 默认仅发送模型推理所需的上下文到用户配置的模型服务。第三方工具、云存储、远程追踪、托管文件检索等外部能力必须满足用户的数据控制要求，并由用户主动选择。
- 模型提供商可能处理或留存请求中的内容。模型适配器与工具应支持选择必要上下文、数据脱敏和避免不必要的数据外传。
- API Key、数据库凭据等敏感信息由 Runtime 的安全存储或服务器环境配置管理。Web 接入时由 Agent Server 负责模型认证。配置、日志与测试数据须避免泄露凭据和私人金融数据。
- 私有远程部署按使用场景通过受控网络或安全的服务端点访问，保留独立服务认证及访问控制。
- 研究工具优先返回结构化数据，携带资产标识、来源、报告期或行情时间、币种、单位、计算口径和关键计算依据。
- 基础研究采用用户导入或用户配置的数据源。未接入真实数据源时明确反映数据能力及缺失情况。

## 8. 演进约定

V1 验证核心 Agent Loop，随后通过本地和服务模式的统一接口建立 CLI、Web GUI、桌面与移动客户端。V2 引入 Skills、MCP 与插件机制，V3 扩展持久化和跨端任务，V4 探索自动化及多 Agent 协作。

重要选型在实际开发时记录选择依据、验证情况和影响。
