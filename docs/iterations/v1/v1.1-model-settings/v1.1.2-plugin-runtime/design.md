# v1.1.2 · 插件运行时与提供商扩展点 · 技术设计

> 状态：**已交付**——2026-12-24 按本设计实现并通过全量验证（`pnpm check` 七包全绿、e2e 6/6）。需求边界见 [PRD](prd.md)；名词见[名词表](../../../../glossary.md)。

## 概述

三个新包加一个宿主改造：

- `packages/plugin-runtime`——中立的装配机制（插件注册、依赖解析、激活、回滚、释放、两级失败审计）
- `packages/platform`——平台能力服务的契约与 Node 实现（HTTP 路由接入、配置域存储），宿主注册它们
- `packages/model-providers`——提供商扩展点契约（`ProviderService`、服务名与类型）：中立归属，任何提供商插件实现它，互不依赖
- `plugins/provider-openai`——OpenAI 兼容提供商插件，承载 v1.1.1 的全部行为（首个真实消费者）
- `apps/server` 瘦身为装配入口：清单、平台服务注册、提供商聚合路由、启停——直写的业务代码全部迁入插件

## 关键技术结论（已实验验证）

**workspace 包以源码分发，零构建链。** Node ≥24 类型剥离「不处理 node_modules 内文件」的限制按**解析后的真实路径**判定——pnpm 的符号链接被 Node 解析为仓库内真实路径（`packages/*/src/*.ts`，在 node_modules 之外），类型剥离正常生效（2026-12-24 以手工符号链接 + `exports: { ".": "./src/index.ts" }` 实测通过）。包不需要 tsc 构建产物，`exports` 直接指向源码。

## 架构总览

```
宿主 apps/server                     运行时 packages/plugin-runtime
  装配清单（数组）────────────────→  createRuntime(entries)
  平台服务注册（激活前）─────────→  服务注册表（按插件记账）
  聚合路由 GET /api/providers ←────  listServices("provider:")（服务枚举）
       │                              │ 拓扑排序 → 激活 → 失败回滚 → 审计
       │                              ▼
       │                          插件 plugins/provider-openai
       │                            activate(ctx)：经 ctx 消费 HttpService / ConfigStoreService，
       │                            注册 provider:openai 服务，挂载 /api/providers/openai/* 三条路由
       ▼
  node:http server ←── RouteRegistry（packages/platform 的路由表适配）
```

宿主服务（HTTP、配置存储）在插件激活**之前**注册；运行时对宿主服务只记账引用、不参与其生命周期（宿主自理）。

## 核心契约（packages/plugin-runtime）

```ts
export interface PluginDeclaration {
  readonly id: string;                          // 插件标识（报告与去重）
  readonly dependencies?: readonly string[];    // 需要的服务名
  readonly provides?: readonly string[];        // 将注册的服务名（拓扑与审计依据）
}

export interface Context {
  /** 查找依赖服务；不存在时抛错（该插件激活失败） */
  getService<T>(name: string): T;
  /** 注册服务；同名冲突抛错；运行时记账（插件, name）供回滚与释放 */
  registerService(name: string, service: unknown): void;
}

export interface Plugin {
  readonly declaration: PluginDeclaration;
  activate(context: Context): Promise<void> | void;
  /** 清理插件自建资源（句柄、订阅）；须容忍「激活中途失败后」被调用 */
  release?(): Promise<void> | void;
}

export interface AssemblyEntry {
  readonly plugin: Plugin;
  readonly required: boolean;                   // 必需标记属装配清单，不属插件
}

export interface SkippedPlugin {
  readonly id: string;
  readonly required: boolean;
  readonly reason: string;                      // 缺失服务 x / 激活失败: msg / 依赖循环 / 声明未注册
}

export interface StartupReport {
  readonly activated: readonly string[];        // 激活成功的插件 id（拓扑序）
  readonly skipped: readonly SkippedPlugin[];
}

/** 必需插件失败时抛出：report 含全部非激活项与原因（聚合，一次报告） */
export class StartupError extends Error {
  readonly report: StartupReport;
}

export interface Runtime {
  /** 宿主在激活前注册平台服务 */
  registerService(name: string, service: unknown): void;
  /** 装配：失败语义见下；必需失败抛 StartupError，否则返回报告（宿主打日志） */
  start(): Promise<StartupReport>;
  getService<T>(name: string): T;
  /** 枚举已注册服务名（排序稳定）；前缀过滤用于同类服务发现（如 provider:*） */
  listServices(prefix?: string): string[];
  /** 逆序释放插件（注销其服务 + 调 release）；宿主服务不动 */
  stop(): Promise<void>;
}

export function createRuntime(entries: readonly AssemblyEntry[]): Runtime;
```

### start() 算法

1. **拓扑排序**：按 `dependencies × provides` 排序；同层按清单顺序。循环依赖的参与者跳过（reason：依赖循环）
2. **按序激活**：`ctx.getService` 缺失 → 该插件跳过（自然形成级联：依赖了已跳过插件的服务时在此暴露）；`activate` 抛错 → **回滚**（注销该插件经 ctx 注册的全部服务 + 调 `release()`）后跳过
3. **激活后校验**：`provides` 声明的服务未注册 → 视为激活失败，同样回滚跳过（防「声明了却没给」）
4. **聚合审计**：`skipped` 中存在 `required` → 抛 `StartupError`（含全部非激活项）；否则返回报告

### stop() 算法

按激活逆序：注销插件注册的服务 + 调用其 `release()`。宿主注册的服务不在其列（宿主关闭自理）。

## 平台能力服务（packages/platform）

```ts
export const SERVICE_HTTP = "http";
export const SERVICE_CONFIG_STORE = "config-store";

export interface HttpService {
  registerRoute(route: RouteRegistration): void;   // method+path 冲突抛错
}
export interface RouteRegistration {
  readonly method: "GET" | "PUT" | "POST" | "DELETE";
  readonly path: string;                            // 精确匹配（本阶段不做参数路由）
  handle(request: HttpRequest): Promise<HttpResponse>;
}
export interface HttpRequest {
  readonly method: string;
  readonly url: URL;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  /** 读取并解析 JSON 体：上限 64KB；超限/非法 JSON 抛 HttpBodyError */
  readJsonBody(): Promise<unknown>;
}
export interface HttpResponse {
  readonly status: number;
  readonly body?: unknown;                          // JSON 序列化
}
```

**node:http 适配器**（宿主创建 server 时使用）：`RouteRegistry` 维护 `method+path → handler` 表；`toRequestListener()` 把 `IncomingMessage/ServerResponse` 翻译成上述契约——404 `{error:"接口不存在"}`、`HttpBodyError` → 400 `{error: msg}`（沿用「请求体过大 / 请求体不是合法 JSON」文案）、handler 未捕获异常 → 500 `{error:"服务内部错误"}` 并 `console.error` 错误消息（不输出请求体，密钥安全约束沿用）。

```ts
export interface ConfigStoreService {
  /** domain＝插件 id；宿主实现负责持久化与权限 */
  read<T>(domain: string): Promise<T | null>;
  write<T>(domain: string, value: T): Promise<void>;
}
```

**文件域实现**：`${AA_HOME|~/.asset-agent}/plugins/<domain>.json`，目录 0700、文件 0600（chmod 兜底，沿用 v1.1.1 语义）；domain 限 `[a-z0-9-]`。旧 `model-config.json` 不迁移（PRD 已定，配置域全新开始）。

## 提供商插件（plugins/provider-openai）

```
plugins/provider-openai/src/
  index.ts        # 插件对象：declaration（provides [providerServiceId("openai")]，依赖 http/config-store）+ activate/release
  identity.ts     # 提供商标识 PROVIDER_ID = "openai"——服务名与路由空间的公共后缀
  provider.ts     # ProviderService 实现：presets、配置读写（经 ConfigStoreService 域 "provider-openai"）、连通性
  presets.ts      # 四家预设提供商常量：DeepSeek / OpenAI / Moonshot / Qwen（名称＋默认地址）
  http.ts         # 三条路由处理（迁移自 apps/server/src/api.ts，行为与文案不变；路径在 /api/providers/openai/ 下）
  config.ts       # ModelConfig 类型与校验（迁移自 apps/web 同名逻辑的服务端版）
  mask.ts         # 脱敏（迁移）
  check.ts        # 连通性（迁移；超时可配，出站用全局 fetch——测试经 vi.stubGlobal 伪造）
```

**ProviderService 契约**（提供商扩展点，定义于 `packages/model-providers`——**扩展点契约住中立架构层，不住实现者的包**：第三方提供商插件实现它时，只依赖契约包，与其他插件零依赖）：

```ts
/** 提供商服务名前缀：每个提供商注册为 provider:<提供商标识>（多提供商并存靠前缀命名空间） */
export const PROVIDER_SERVICE_PREFIX = "provider:";

/** 提供商标识限 [a-z0-9-]（兼作路由空间 /api/providers/<id> 的路径段）；构造服务名 provider:<id> */
export function providerServiceId(providerId: string): string;

export interface PresetProvider {
  readonly id: string;
  readonly name: string;
  readonly baseUrl: string;
}
export interface ProviderService {
  readonly presets: readonly PresetProvider[];
  loadConfig(): Promise<ModelConfigView | null>;          // 脱敏视图
  saveConfig(input: ModelConfigInput): Promise<ModelConfigView>;  // 密钥留空＝保留存量
  check(input: { baseUrl: string; apiKey?: string }): Promise<ConnectivityResult>;
}
```

类型 `ModelConfigView / ModelConfigInput / ConnectivityResult` 与 v1.1.1 语义一致，随 `packages/model-providers` 导出。HTTP 三条路由（`GET/PUT /api/providers/openai/model-config`、`POST /api/providers/openai/model-config/check`）经 `HttpService` 挂载——路径移入提供商命名空间 `/api/providers/<id>/*`，请求/响应与错误信封 `{error, fields}` **逐字沿用 v1.1.1**。行为基准＝信封与文案不变（URL 随命名空间迁移，浏览器侧同步改为「先发现提供商、再取配置」）。

## apps/server（宿主，瘦身后）

```
apps/server/src/
  main.ts          # 装配入口：环境解析、宿主启动、http listen、SIGINT/SIGTERM→优雅关闭
  host.ts          # createHost：平台服务注册＋聚合路由 GET /api/providers（经 listServices 枚举 provider:*）
  assembly.ts      # 装配清单（数据形态：AssemblyEntry 数组，来源可替换的演进承诺落点）
```

原 `api.ts / config-store.ts / mask.ts / check.ts / utils.ts` 全部迁移：业务归插件、HTTP 适配归 `packages/platform`、`asRecord` 随 HTTP 体解析归 platform、`isHttpUrl/normalizeBaseUrl` 随插件（与 web 端的同名工具仍为两份，上提触发点不变）。

`main.ts` 流程：解析 `AA_HOST/AA_PORT/AA_HOME` → `createHost(home)`（注册 `SERVICE_HTTP`（含路由表的适配器）与 `SERVICE_CONFIG_STORE`（文件域实现），挂聚合路由 `GET /api/providers`）→ `await runtime.start()`（`StartupError` → 打印聚合报告后 `process.exit(1)`；报告中的可选跳过项 `console.warn`）→ `server.listen` → SIGINT/SIGTERM：`server.close` + `await runtime.stop()`。

## 实现顺序（三步，每步独立验证）

1. **`packages/plugin-runtime` + 单测**（含测试插件：注册/依赖/级联/回滚/两级审计/循环/释放——测试插件即「扩展预留」的验证形态）
2. **`packages/platform` + 单测**（http 适配契约与 404/400/500 文案；config-store 文件域与权限）
3. **`plugins/provider-openai` 迁移 + `apps/server` 装配改造 + 删旧直写路径**（一次切换，不留双轨）→ 全量 `pnpm check` + e2e 行为基准

## 测试方案

- **plugin-runtime（vitest）**：装配顺序＝拓扑序；provides 声明未注册→失败回滚；缺失依赖→跳过（必需→`StartupError` 聚合含多项与原因、必需标记）；级联跳过（可选插件失败→其依赖者跳过）；激活中途抛错→已注册服务注销+`release()` 被调；`stop()` 逆序、宿主服务不受影响；`registerService` 同名冲突；服务枚举 `listServices`（全量含宿主、前缀过滤、回滚与停止后退出枚举）
- **platform（vitest）**：路由注册冲突；适配器 404/400（体超限、非法 JSON）/500 文案逐项断言；config-store 读写/域隔离/0600 权限/损坏文件按无配置容错（沿用 v1.1.1 语义）
- **model-providers（vitest）**：`providerServiceId` 构造与标识规则（非法标识抛错）
- **provider-openai（vitest）**：v1.1.1 的 `api/config-store/check/mask` 测试迁移改造（存储经注入 fake；出站 fetch 经 `vi.stubGlobal` 伪造），断言与文案原样；新增 presets 断言；网络守卫（`setupFiles`：回环放行、其余出站抛错，守卫自证测试兼验接线）
- **apps/server（vitest）**：装配冒烟——临时端口起完整宿主，三条路由经真实 http 验证（原 `api.test.ts` 形态收窄为冒烟）；聚合路由 `GET /api/providers`；第二个提供商插件并存（服务名与路由空间互不冲突，宿主与既有插件零改动）
- **行为基准**：`apps/web` 全部单测与 e2e（含 `settings/tokens/visual-baseline`）原样通过；`AA_HOME` 临时目录下走新配置域路径

## 交付物

- `packages/plugin-runtime`、`packages/platform`、`packages/model-providers`、`plugins/provider-openai` 四个包与全部测试；`apps/server` 瘦身后的装配入口
- 名词表：`(v1.1.2 落地)` 标注摘除，实际标识符与文档核对
- 质量门：仓库根 `pnpm check` 通过；视觉验收不适用（UI 无变更，e2e 的 visual-baseline 帧作为回归证据自动重跑）

## 技术决策记录

- 2026-12-24：**workspace 包源码分发、零构建链**——实测 Node 类型剥离经符号链接真实路径穿透（node_modules 限制按解析后路径判定），`exports` 直接指向 `src/*.ts`；此前 isHttpUrl 讨论中「共享包需构建链」的前提由此修正，包级共享的成本大幅下降。
- 2026-12-24：平台能力契约与 Node 实现落 `packages/platform`（架构文档既有定位「原生系统能力经平台适配」）；PRD 载体行为粗粒度，本设计细化出该包。宿主注册、插件消费，运行时对二者中立。
- 2026-12-24：`Context.registerService` 由运行时记账 → 失败回滚与 stop 释放自动注销，`release()` 只负责插件自建资源（须容忍激活失败后被调）——回滚语义「当它没来过」由此成立。
- 2026-12-24：`provides` 声明驱动拓扑排序与激活后校验（声明未注册＝激活失败）——静态装配下依赖解析在激活前完成。
- 2026-12-24：`ProviderService` 契约定居 `packages/model-providers`（V0 架构既有定位）。曾拟「暂住 provider 插件包、第二消费者出现时上提」，被用户反例推翻：第三方提供商插件实现扩展点时不应依赖另一个插件的包——**扩展点契约住中立架构层，不住实现者的包**；上提不再等触发点，现在就放对位置。
- 2026-12-24：配置域文件 `${AA_HOME}/plugins/<插件id>.json`；错误信封 `{error, fields}` 与全部接口文案逐字沿用 v1.1.1（行为基准），V1.2 统一客户端时演进（v1.1.1 design 备忘仍有效）。
- 2026-12-24：对照确认 dsh 同构：`dsh-llm`（中立契约）↔ `packages/model-providers`；`dsh-llm-deepseek`（协议传输独立成包，被 api-key/account 两个认证插件共用）提示 OpenAI 兼容协议在「同协议第二认证方式插件」出现时拆中立共享包；dsh 的契约兼聚合服务形状（多提供商路由）是 V1.2 Agent Runtime 的演化终点，本阶段纯契约。
- 2026-12-24：**提供商扩展点改为前缀命名空间**——服务名 `provider:<id>` 取代单槽 `"provider"`，配套三件：`runtime.listServices(prefix)`（同类服务发现）、宿主聚合路由 `GET /api/providers`、插件路由空间 `/api/providers/<id>/*`；浏览器改为先发现提供商再取配置。动因：单槽下第二个提供商插件注册必然「服务名冲突」，而扩展点形状应在第一个真实消费者（V1.2 Agent Runtime）出现前定型——此后加提供商＝只加插件条目（集成测试「第二个提供商插件并存」验证）。多提供商选择界面仍属后续版本（PRD 范围不变），模型→提供商路由仍属 V1.2；上条 dsh 对照的「聚合形状」由枚举承担其最小形态。
- 2026-12-24：**出站 fetch 不再以构造参数注入**——原 `fetchImpl` 贯穿宿主/装配/插件/实现五层签名，生产路径零调用，纯为测试存在（用户指出：测试缝不应长在生产 API 上）。测试改用 vitest 原生伪造：`vi.stubGlobal("fetch", …)` + `vi.unstubAllGlobals()`；provider-openai 与 apps/server 的 `setupFiles` 置网络守卫（回环放行、其余出站抛错）——「单测不依赖外部网络」由约定变结构，守卫自证测试兼验接线。将来需要自定义 HTTP 栈（代理/agent）时按 SDK 先例（OpenAI/Stripe 的 fetch 选项）做成配置项，不再复活构造参数；`checkConnectivity` 保留 `timeoutMs` 选项（真实行为旋钮）。
