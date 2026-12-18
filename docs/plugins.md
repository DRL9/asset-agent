# 工具与插件设计

Asset Agent 通过统一工具协议开放金融研究能力。`packages/` 定义共享能力接口并提供可复用实现，`plugins/` 将能力接入 [Plugin Runtime](runtime.md)，包括装配入口和插件特有的领域扩展。用户可配置的 MCP、API 与研究插件随需求逐步引入。Agent Runtime 通过 Tool Registry 发现并执行工具。

## 1. 职责关系

```mermaid
flowchart TD
    Agent[Agent Runtime] --> Registry[Tool Registry]
    Agent --> Executor[Tool Execution Pipeline]
    Executor --> Registry

    Manager[Plugin Manager] --> Runtime[Plugin Runtime]
    Runtime -->|激活与释放| CorePlugin[基础服务及工具插件]
    Runtime -->|激活与释放| Research[研究插件]
    Runtime -->|装配连接| MCP[MCP Client]
    Runtime -->|装配适配器| API[私有 API 适配器]
    CorePlugin --> Registry
    Research --> Registry
    MCP --> Registry
    API --> Registry

    Research --> Skills[Skills]
    Research --> UI[可选交互资源]
    Executor --> Tool[Tool 实现]
    Tool --> Provider[金融或平台 Provider]
```

| 模块 | 职责 |
| --- | --- |
| Plugin Runtime | 管理已选插件的激活、服务装配、资源所有权与释放。 |
| Tool Registry | 注册、查询和发现可用工具，向 Agent 提供工具定义及对应执行入口。 |
| Tool Executor | 通过统一执行流水线完成参数校验、可用性与权限检查、工具执行和结果标准化。 |
| Plugin Manager | 管理插件的发现、配置、安装、版本与启用选择，将 Runtime 中的激活和释放委托给 Plugin Runtime。 |
| Skills | 封装投资研究领域知识、操作流程、分析约定，并按需加载到 Agent 上下文。 |
| MCP Client | 发现已配置 MCP Server 暴露的能力并执行工具调用。 |

Tool Registry 与模型、GUI 和插件分发方式保持独立。工具注册具有明确的撤销入口，由贡献工具的 Plugin 持有，并在 Plugin Context 释放时清理。Plugin Manager、MCP Client 和 Skills 加载能力随 V2 实际接入需求实现。

工具作为 Provider 能力的消费方，将领域能力转换为模型可理解的工具定义和结果。Provider 接口归对应能力模块所有，具体实现由 Plugin 通过 Context 装配。多个工具可以共同使用同一个金融数据或运行环境 Provider。

## 2. Tool 设计

V1 的工具定义至少表达以下信息。

- 稳定的工具标识、供模型理解的名称与描述。
- 结构化输入 Schema 以及执行入口。
- 工具执行结果和错误形式。
- 必要的能力要求，例如使用本地文件、只读金融数据或访问用户已配置的服务。

Agent 在每个 Step 开始时获取当前可用的工具定义，发送给模型。实际请求工具时，通过 Tool Executor 校验调用所对应的定义，并复核当前可用性及权限。

金融研究工具优先返回结构化数据、来源、时间、数据口径与计算结果，保留必要的计算依据。明确缺失数据、来源冲突及分析假设，禁止编造金融数据或工具结果。

## 3. Tool Execution Pipeline

统一工具流水线由三个固定阶段组成。初期通过简单函数调用串联，新增工具只需实现自己的定义和执行入口。

```mermaid
flowchart TD
    A[Agent 记录 tool/call] --> B[Pre-execute]
    B -->|允许执行| C[Execute]
    B -->|校验失败、拒绝或取消| D[Post-execute]
    C -->|成功、异常或中断| D
    D --> E[返回统一结果]
    E --> F[Agent 记录 tool/result]
    F --> G[Session 投影 / 后续推理 / GUI / CLI]
```

| 阶段 | 职责 |
| --- | --- |
| Pre-execute | 查找当前步骤可用的工具、校验完整参数、检查能力、权限及取消状态。 |
| Execute | 调用注册的工具实现，将取消信号传递给 Provider，并处理超时、异常或取消。V1 按顺序逐一执行工具调用。 |
| Post-execute | 将成功、参数错误、拒绝、工具异常、超时或取消等情况转换为统一结构化结果，保留明确的工具调用标识及必要的错误信息。 |

所有调用结果通过 Post-execute 统一返回。执行状态无法确认时应明确标识结果未知，保持失败信息的真实性。Agent Runtime 在流水线执行前追加 `tool/call`，在取得最终结果后追加 `tool/result`，并在后续推理中读取 Session 已提交的结果。

后续需要加入人工审批、缓存策略、异步工具执行、执行统计或结果转换时，优先在合适的执行阶段扩展。通用中间件与动态钩子机制按真实使用需求引入。

## 4. 插件能力

| 类型 | 能力来源 | 示例 |
| --- | --- | --- |
| 基础服务插件 | `plugins/` 中随 APP 或 Agent Server 分发的服务与能力装配入口 | Agent、模型、Session Store、工具及研究能力 |
| MCP 插件 | 用户配置的本地或私有 MCP Server | Python 股票分析、QuantLib 债券分析 |
| API 插件 | 对已有系统或服务的适配 | 已有基本面数据库、股票筛选服务 |
| Skill | 研究知识、操作流程和分析规范 | 五规则分析 Skill |
| 可选 GUI 资源 | 同一工具结果的图表或结构化交互组件 | 财务报表、估值及收益变化图 |

一个插件可以组合多种能力。例如“股票基本面研究”插件可提供财务数据查询与分析工具、五规则分析 Skill，以及基于同一结构化结果呈现的财务报表界面。

V1 项目内 Plugin 通过代码声明自身标识、服务依赖和激活入口，由 Plugin Runtime 管理资源注册与释放。其入口直接位于 `plugins/`，依赖 `packages/` 对应模块的公开接口和实现，负责构造实例、注册服务或工具及管理资源。独立研究插件可包含领域实现、数据源适配或 MCP/API 连接能力。用于安装和分发的插件来源、描述文件、版本及配置结构随实际插件管理需求确定。

Plugin 的文件组织及示例见 [Plugin Runtime 设计](runtime.md#3-plugin-装配)。

### Python 插件目录

按研究领域组织插件，独立的 Python 实现放在对应插件目录，使用自己的依赖定义和源码目录。下面以股票和债券研究为例。

```text
plugins/
├── agent.ts                # TypeScript 插件装配入口示例
├── market-data/
│   ├── pyproject.toml
│   └── src/market_data/     # 多数据源接入和统一数据服务
├── stock-research/
│   ├── pyproject.toml
│   ├── src/stock_research/  # Python 金融分析与 MCP/API 服务
│   └── skills/              # 领域研究方法
└── bond-research/
    ├── pyproject.toml
    └── src/bond_research/   # Python 债券定价及风险分析
```

以上为后续可能采用的插件结构示例。通用 TypeScript 金融计算与研究工具实现放在 `packages/research/`，随产品分发的研究工具通过 `plugins/` 的 Plugin 入口注册。已有独立的 Python 研究项目可直接提供 MCP 或 API，由 Asset Agent 配置接入。

### 统一金融数据插件

`plugins/market-data/` 为计划中的共享金融数据插件，供股票、债券、基金及其他研究能力复用。Market Data Provider 接口定义统一的数据查询契约，AkShare 作为首批 Provider 实现之一，后续可以增加已有 MySQL 数据库、其他金融数据 API 或本地文件等来源。数据服务消费这些 Provider 并完成标准化和融合，供 MCP/API 工具统一使用。

```text
market-data/
├── pyproject.toml
└── src/market_data/
    ├── providers/           # 数据源接口及 AkShare 等适配器
    ├── normalization/       # 统一资产标识、字段、时间与单位
    ├── fusion/               # 数据匹配、来源优先级、冲突处理与补全
    ├── storage/              # 按需使用本地缓存与持久化
    └── mcp_server.py         # 面向 Agent 的统一数据工具入口
```

- 每个 Provider 负责对应数据源的查询、原始响应解析与错误处理。按需求接入和启用数据源。
- 标准化层统一资产标识、交易市场、报告期或行情时间、币种、单位和计算口径，建立与供应商解耦的领域数据模型。
- 融合层按数据类型选择主数据源、补全缺失数据、识别重复记录及处理冲突。仅对口径可比较的数据进行合并，经必要校验后选择可信记录，保留冲突和原始来源供回查。
- 数据层保留来源、获取时间与必要的转换依据，按需缓存原始及规范化数据。外部采集由用户显式配置，数据存储由用户控制。
- MCP/API 工具对外提供统一的金融数据能力，例如历史行情、财务报表、债券行情等。Agent 和研究插件通过统一接口使用结果，减少对单个数据供应商的依赖。

早期先接入 AkShare 并验证统一数据模型，增加第二个 Provider 后再逐步验证真实数据的融合规则。目录内部划分是设计示例，随实际需求建立。

## 5. 跨平台与数据约定

- 项目插件应按目标运行平台验证依赖。移动端和其他受限运行环境能通过私有 API 或 MCP 接入其无法直接执行的能力。
- Python 工具与系统相关库可以在用户控制的运行环境中独立运行，由 Agent 通过约定接口调用。
- 工具发现与执行受用户配置和运行环境的实际可用能力约束，加载成功后再向模型提供其定义。
- 外部工具、传输范围、数据访问与认证由用户配置。默认使用内置工具和私有数据能力，金融工具以只读研究为主。
- 可选 GUI 资源使用结构化工具结果进行渲染；CLI 和仅支持文本的客户端仍能消费同一工具结果。
- 插件扩展机制从内置注册、MCP 发现与配置逐步演进，分发、安装与动态代码加载方式在有实际需求时确定。

## 6. 迭代计划

- V1：通过静态 Plugin 装配 Tool Registry、固定三阶段工具执行流水线及少量金融工具，将工具调用与结果记录到 Session，验证关闭或激活失败时的注册清理。
- V2：接入 Skills、MCP、私有 API 与插件管理，复用现有研究能力。
- V3 及后续：按实际需求支持更完善的插件配置、权限、版本管理及交互组件。
