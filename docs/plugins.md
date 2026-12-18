# 工具与插件设计

Asset Agent 通过统一工具协议开放金融研究能力。用户可以逐步获得更多领域工具，Agent Runtime 通过注册和执行接口使用它们。插件化能力在基础 Tool Calling 验证后逐步引入。

## 1. 职责关系

```mermaid
flowchart TD
    Agent[Agent Runtime] --> Registry[Tool Registry]
    Agent --> Executor[Tool Executor]
    Executor --> Registry

    Builtin[内置工具] --> Registry
    Plugin[Plugin Manager] --> Registry
    MCP[MCP Client] --> Registry
    API[私有 API 适配器] --> Registry

    Plugin --> Skills[Skills]
    Plugin --> UI[可选交互资源]
```

| 模块 | 职责 |
| --- | --- |
| Tool Registry | 注册、查询和发现可用工具，向 Agent 提供工具定义及对应执行入口。 |
| Tool Executor | 校验参数、检查工具可用性与权限、执行工具、处理结果和错误。 |
| Plugin Manager | 管理插件配置、启用状态、版本与生命周期，将插件中可用的能力注册至 Runtime。 |
| Skills | 封装投资研究领域知识、操作流程、分析约定，并按需加载到 Agent 上下文。 |
| MCP Client | 发现已配置 MCP Server 暴露的能力并执行工具调用。 |

Tool Registry 与模型、GUI 和插件分发方式保持独立。Plugin Manager、MCP Client 和 Skills 加载能力随 V2 实际接入需求实现。

## 2. Tool 设计

V1 的工具定义至少表达以下信息。

- 稳定的工具标识、供模型理解的名称与描述。
- 结构化输入 Schema 以及执行入口。
- 工具执行结果和错误形式。
- 必要的能力要求，例如使用本地文件、只读金融数据或访问用户已配置的服务。

Tool Executor 通过注册信息调用工具，在统一的执行过程中完成输入校验和错误处理，向 Agent 返回与原始调用关联的结果。同一工具结果可以用于 GUI 展示、CLI 输出和 Agent 的后续推理。

金融研究工具优先返回结构化数据、来源、时间、数据口径与计算结果，保留必要的计算依据。明确缺失数据、来源冲突及分析假设，禁止编造金融数据或工具结果。

## 3. 插件能力

| 类型 | 能力来源 | 示例 |
| --- | --- | --- |
| 内置插件 | 随 APP 或 Agent Server 分发的工具与研究能力 | 基础财务指标、收益计算 |
| MCP 插件 | 用户配置的本地或私有 MCP Server | Python 股票分析、QuantLib 债券分析 |
| API 插件 | 对已有系统或服务的适配 | 已有基本面数据库、股票筛选服务 |
| Skill | 研究知识、操作流程和分析规范 | 五规则分析 Skill |
| 可选 GUI 资源 | 同一工具结果的图表或结构化交互组件 | 财务报表、估值及收益变化图 |

一个插件可以组合多种能力。例如“股票基本面研究”插件可提供财务数据查询与分析工具、五规则分析 Skill，以及基于同一结构化结果呈现的财务报表界面。

插件入口需要能够描述自身标识、版本、能力及配置需求。具体插件描述文件与加载协议在 V2 确定。V1 通过代码或配置注册内置工具，为后续扩展验证工具接口。

### Python 插件目录

按研究领域组织插件，独立的 Python 实现放在对应插件目录，使用自己的依赖定义和源码目录。下面以股票和债券研究为例。

```text
plugins/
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

以上为后续可能采用的插件结构示例。通用 TypeScript 金融计算与内置工具放在 `packages/research/`。已有独立的 Python 研究项目可直接提供 MCP 或 API，由 Asset Agent 配置接入。

### 统一金融数据插件

`plugins/market-data/` 为计划中的共享金融数据插件，供股票、债券、基金及其他研究能力复用。AkShare 作为首批数据源之一，通过 Provider 接口接入，后续可以增加已有 MySQL 数据库、其他金融数据 API 或本地文件等来源。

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

## 4. 跨平台与数据约定

- 内置插件应按目标运行平台验证依赖。移动端和其他受限运行环境能通过私有 API 或 MCP 接入其无法直接执行的能力。
- Python 工具与系统相关库可以在用户控制的运行环境中独立运行，由 Agent 通过约定接口调用。
- 工具发现与执行受用户配置和运行环境的实际可用能力约束，加载成功后再向模型提供其定义。
- 外部工具、传输范围、数据访问与认证由用户配置。默认使用内置工具和私有数据能力，金融工具以只读研究为主。
- 可选 GUI 资源使用结构化工具结果进行渲染；CLI 和仅支持文本的客户端仍能消费同一工具结果。
- 插件扩展机制从内置注册、MCP 发现与配置逐步演进，分发、安装与动态代码加载方式在有实际需求时确定。

## 5. 迭代计划

- V1：完成 Tool Registry、Tool Executor 和少量内置金融工具。
- V2：接入 Skills、MCP、私有 API 与插件管理，复用现有研究能力。
- V3 及后续：按实际需求支持更完善的插件配置、权限、版本管理及交互组件。
