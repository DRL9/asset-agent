# Asset Agent

## 项目约定

- 以用户当前任务和 [迭代路线](docs/roadmap.md) 为开发范围。
- 按需查阅 [架构设计](docs/architecture.md)、[Plugin Runtime](docs/runtime.md)、[工具与插件](docs/plugins.md) 和 [产品愿景](docs/vision.md)。阶段目标与进度索引维护在迭代路线，技术决策维护在设计文档，大功能与 feature 的 PRD 及设计维护在 `docs/iterations/`（约定见「文档维护」）；AGENTS.md 随长期工程约定变化而更新。
- README 面向产品用户；编码约定放在 AGENTS.md，详细设计放在 docs/。代码使用英文命名，项目文档使用中文。
- 术语约定：「模型」专指大模型/模型服务；抽象含义用「机制」「抽象」「约定」表述，避免与领域词混淆。文档面向人：行话与压缩语不代替解释；中文名词与代码概念的对照维护在[名词表](docs/glossary.md)，新概念随代码同步登记。

## 文档维护

- 文档唯一主源是本仓库 `docs/`，不以外部平台承载文档正文。总纲文档（vision / architecture / runtime / plugins）在大版本节点修订；[迭代路线](docs/roadmap.md) 是唯一进度源。
- 迭代文档按 `docs/iterations/<大版本>/<小版本>-<大功能>/<序号>-<feature>/` 组织，如 `docs/iterations/v1/v1.1-model-settings/v1.1.1-settings-page/`。小版本号对应 roadmap 子阶段；目录名用英文 slug。小版本以用户视角的大功能命名（如 `model-settings`、`web-gui`、`desktop-app`），feature 优先以可验证的能力表述命名，纯基建单元可用模块名。
- feature 编号在起草 PRD 时分配，废弃即烧号不回收，目录顺序保持真实演进顺序；单阶段编号逼近 x.9 视为阶段过大的信号，应拆分小版本。bugfix 接续序号并加 `fix-` 前缀（如 `v1.2.10-fix-session-replay/`），内容为一份 `fix.md`（根因、方案、验证）。
- feature 目录内维护 `prd.md`（目标、场景、范围、验收清单、产品级决策记录）与 `design.md`（技术方案、接口/事件/数据结构、技术决策记录）；涉及 UI 视觉的 feature 另维护 `visual-acceptance.md`（验收清单与运行记录，见 [验收链路](docs/acceptance.md)）。PRD 只描述功能：技术方案、模块设计、视觉细则与测试策略一律不写入。验收清单唯一归属 PRD：roadmap 中的细项在对应 PRD 起草时下移，roadmap 保留阶段目标、验收条件与 feature 索引链接。
- 目录编号是交付单元序号，与 `package.json` 及 git tag 的发布版本号相互独立。
- PRD 与设计经用户确认后才开始对应编码；编码中的方案变更当场回写 `design.md` 决策记录；交付时更新 roadmap 进度并在 PRD 记录实际交付与验收结论，文档变更与代码变更进入同一或紧邻提交。

## 架构约束

- TypeScript Monorepo，React + Tauri 2 用于 GUI，Node.js 用于 CLI 和 Agent Server。原生系统能力通过平台适配实现。
- `apps/` 存放客户端与服务入口，`packages/` 定义能力接口并提供可独立复用的实现，`plugins/` 负责将能力接入 Runtime，`tests/` 存放跨模块验证。
- 项目内 Plugin 直接位于 `plugins/`，负责解析依赖、构造实例、注册能力及管理生命周期。插件特有的领域能力可在插件内部实现，跨插件共享的能力归入 `packages/`。应用与插件通过公开接口依赖共享包，共享包保持独立于应用和插件装配。
- 共享金融研究能力位于 `packages/research/`。专业 Python 工具按插件独立管理，通过私有 API 或 MCP 接入。
- `packages/agent-core/` 保持平台无关；React、HTTP、数据库、Node.js/Tauri 专属 API 通过对应入口或适配层接入。依赖须验证目标 Node.js / WebView 环境兼容性。
- `packages/plugin-runtime/` 是平台无关的通用 Context、Service 装配及 Plugin 生命周期模块。可替换能力通过 Provider 接口暴露；Plugin 装配具体实现，领域模块依赖接口。
- Plugin 声明服务依赖，服务、工具和资源的注册具有明确的所有者与释放入口。激活失败或关闭时释放已获取的资源。
- 独立 APP 内置 Runtime，CLI 支持本地运行；Web GUI 连接本地或私有 Agent Server。APP、CLI 亦可连接私有服务。
- 本地与远程模式共享 Agent 接口、事件及工具结果协议。研究逻辑在 Runtime 或工具侧执行，GUI 负责交互和展示。

## Agent 与工具

- 模型供应商、Base URL、认证、模型标识均可配置；协议差异封装于模型适配器。
- Session 采用追加式持久事件记录及状态投影，模型输入与工具结果可回查。实时增量事件独立于持久事件，重放会话保持只读。
- 维护消息顺序、工具调用标识和运行状态；正确处理参数增量、工具错误、模型失败、取消和任务终止。
- Tool Registry 负责工具注册和发现，Tool Executor 统一经过 Pre-execute、Execute、Post-execute 阶段。Agent Runtime 记录工具调用及最终结果，GUI 和 CLI 共享结构化结果。

## 隐私与凭据

- 会话、记忆、任务和金融数据保存在用户控制的 Runtime 环境中。默认仅向配置的模型 API 发送必要上下文，其他外部数据服务和工具由用户主动配置。
- 凭据通过 Runtime 侧安全存储或服务端配置管理，禁止写入源码、仓库、日志和测试数据。Web 由 Agent Server 持有模型凭据。

## 实现与验证

- 每次完成代码改动后，格式化受影响的模块，并在仓库根目录执行 `pnpm check`，通过检查后再交付。工作区模块提供 `check` 脚本，汇总模块适用的格式检查、静态检查、类型检查及测试，并提供 `format` 脚本执行格式化。
- 涉及 UI 视觉的 feature 交付前必跑一轮视觉验收：按 [验收链路](docs/acceptance.md) 采集证据并由模型逐条判定，运行记录写入 feature 目录的 `visual-acceptance.md`。该链路依赖会话与外部模型，不进入 `pnpm check` 门禁。
- 保持已有接口、数据与跨端协议兼容；重试、异常、中断和取消时确保运行状态一致，避免重复执行产生副作用。
- mock 与模拟数据属于测试侧：产品实现按真实能力交付，测试以可重复的模拟模型、工具及脱敏金融数据隔离外部依赖；实际接入模型或数据源时验证对应接口。
- 跨平台改动验证受影响的运行环境和构建流程，汇报实际验证结果与未验证的平台。

## CodeGraph

当仓库根目录存在 `.codegraph/` 时，定位代码或理解调用链优先使用 `codegraph_explore` 或 `codegraph explore`。无索引时使用常规代码查找工具。
