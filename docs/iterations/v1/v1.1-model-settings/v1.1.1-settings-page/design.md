# v1.1.1 · 模型配置页面 · 技术设计

> 状态：**待确认**——确认后开始编码。需求边界见 [PRD](prd.md)。

## 概述

交付两部分：`apps/web` 的模型配置页面，以及 `apps/server` 的**最小本地服务**（Agent Server 的种子）。配置与密钥由服务端持有（本机私有文件），浏览器零密钥、只做界面与脱敏展示；连通性验证由服务端代发。UI 侧同步确立 design tokens 与组件工程规范。需求以 PRD 为准。

## 现状

- `apps/web`：React 19 + Vite 7 + TypeScript + vitest/RTL 脚手架（App.tsx 空壳，test setup 就绪）；dev 端口 1420（strictPort，与 Tauri 约定一致）
- `apps/server`：空目录，本 feature 落入第一个可运行实现

## 视觉方向

终端骨架 + 书房正文；浅色主题取书房基调，深色主题取终端基调。字体三线制：

- **标题**：衬线栈（`Songti SC` / `Noto Serif SC` / `SimSun` / serif）——书卷气
- **正文与控件**：无衬线系统栈（`PingFang SC` / `Microsoft YaHei` 兜底）
- **数值与代码**：等宽栈（`SF Mono` / `JetBrains Mono` / Menlo / Consolas，中文兜底避免 Windows 回退宋体）——延迟、时间戳一律等宽

## Design tokens

### 两层结构（CSS 自定义属性，命名空间 `--aa-`）

- **原语层**：主题无关的原料
  - `--aa-warm-0 … 900`：暖灰阶（浅色主题取用）
  - `--aa-cool-0 … 900`：冷蓝灰阶（深色主题取用）
  - 状态色与强调色的深浅两枚：`--aa-green-600/300`、`--aa-red-600/300`、`--aa-amber-600/300`、`--aa-teal-700/300`
- **别名层**（组件唯一允许消费的变量）：
  - 表面：`--aa-bg-base` / `--aa-bg-surface` / `--aa-bg-field`（表单控件底）
  - 文字：`--aa-label-primary` / `--aa-label-secondary` / `--aa-label-muted`
  - 边框：`--aa-border-subtle` / `--aa-border-default`
  - 状态：`--aa-status-success/danger/warning/info` 及 `*-bg` / `*-border` 变体
  - 强调：`--aa-accent` / `--aa-accent-pressed` / `--aa-focus-ring`
- 尺寸与动效原语：字阶 `--aa-text-xs/sm/md/lg/xl`（12/13/14/16/20）；间距 `--aa-space-1…8`（4px 基数）；圆角 `--aa-radius-sm/md/lg`（4/6/10px，终端骨架取小圆角）；动效 `--aa-duration-fast/base/slow`（120/200/300ms）+ 标准缓动
- 字体 token：`--aa-font-serif` / `--aa-font-sans` / `--aa-font-mono`；正文行高 1.6、控件 1.5、标题 1.3

### 关键取值（浅 / 深）

| 别名 | 浅色（书房） | 深色（终端） |
| --- | --- | --- |
| bg-base | `#FAF8F4` | `#10151D` |
| bg-surface | `#FFFFFF` | `#161D27` |
| bg-field | `#FFFFFF` | `#0C111A` |
| border-subtle | `#E5E0D5` | `#232C39` |
| border-default | `#BCB4A3` | `#374354` |
| label-primary | `#262A30` | `#E4E9F0` |
| label-secondary | `#63615A` | `#9AA4B4` |
| label-muted | `#98958B` | `#667184` |
| accent | `#0D5D66`（墨青） | `#4FB8BF`（终端青） |
| status-success | `#217A45` | `#3FBF7E` |
| status-danger | `#B23A30` | `#E4695C` |
| status-warning | `#8F5E14` | `#D2A03F` |

状态色 `*-bg`/`*-border` 变体浅色用淡底实线、深色用低透明度叠色，随 tokens.css 定稿。完整映射在 `tokens.css` 中维护。

### 主题机制

- `html[data-theme="light" | "dark"]`，别名在两套规则块分别指向 warm / cool 原语
- 初始主题：`index.html` 内联 bootstrap 脚本（读 `localStorage['aa.theme']`，缺省读 `matchMedia`，同步写 `data-theme`，防 FOUC）
- 显式选择存 `localStorage['aa.theme']`；未选择时跟随系统变化
- `prefers-reduced-motion: reduce` 时动效全局禁用
- 主题属 UI 偏好，留在浏览器 localStorage（与服务端持有的配置分离）

## 前端工程规范

通用规范随本 feature 成文于 [docs/frontend.md](../../../../frontend.md)——目录职责（共享层/功能目录划分）、CSS Modules 与 token 消费规则、导入约定（`@` 别名按模块边界）、组织与抽象原则、可访问性基线与测试模式。本节不再复述，避免双源漂移。

## 最小本地服务（`apps/server`，Agent Server 种子）

零框架依赖：`node:http` 实现，JSON over HTTP。Node ≥24 原生类型剥离直接跑 `.ts`（代码限可擦除语法：无 enum/namespace，`import type` 显式标注）；`tsc --noEmit` 类型检查。

```
apps/server/src/
  main.ts          # 启动（默认监听所有网卡的 8787 端口，env AA_HOST / AA_PORT 可改）
  api.ts           # 路由与请求处理
  config-store.ts  # 配置文件读写（AA_HOME，默认 ~/.asset-agent）
  mask.ts          # 密钥脱敏（纯函数）
  check.ts         # 连通性检查（fetch /models，超时与错误分类）
  utils.ts         # 与业务无关的通用工具（isHttpUrl / asRecord / normalizeBaseUrl）
```

- dev：`node --watch src/main.ts`（root 脚本 `dev:server`）；工具链与 web 包一致（prettier/eslint/typecheck/vitest 汇总为 `check`）
- **与 V1.2 的关系**：本服务是 Agent Server 的种子而非终态——V1.2 会以 Plugin Runtime 重新装配服务端能力并定义统一 Agent 客户端接口，本阶段的 `/api` 接缝届时演进；配置文件与端点形态允许变化，页面侧经 API 客户端隔离改动

## HTTP 接口

| 端点 | 作用 | 请求 / 响应 |
| --- | --- | --- |
| `GET /api/model-config` | 读取配置 | → `{ baseUrl, modelId, savedAt, apiKeyMasked } \| null` |
| `PUT /api/model-config` | 保存 | ← `{ baseUrl, modelId, apiKey? }`；`apiKey` 缺省/为空 = 保留已存密钥 → 返回脱敏视图 |
| `POST /api/model-config/check` | 连通性验证 | ← `{ baseUrl, apiKey? }`（页面当前值；`apiKey` 空则用已存密钥）→ `{ ok, latencyMs }` 或 `{ ok: false, error: { kind, message } }` |

- 校验（服务端与页面双侧，服务端为准）：baseUrl 必填且 http(s) URL、modelId 必填；`PUT` 校验失败返回 400 + 字段错误
- 脱敏规则（仅服务端执行）：长度 ≥8 时「前 3 + `••••` + 后 4」，过短全 `••••`；**原始密钥永不出服务端**
- 密钥编辑 UX：已保存时密钥输入框为空并提示「已保存（`sk-••••3f2a`），留空保持不变」
- **临时形态声明**：本节接口形状与错误信封 `{ error, fields }` 是 v1.1.1 的过渡约定——服务端（写入）与 web 客户端（`request<T>` 裸解析）各持一份、无共享类型；V1.2「定义统一 Agent 客户端接口」时上提为共享客户端层并类型化信封，届时本节随之作废

## 存储

- 配置文件：`{AA_HOME|~/.asset-agent}/model-config.json`，内容 `{ baseUrl, apiKey, modelId, savedAt }`
- 目录 `0700`、文件 `0600`（写入时设置）；凭据不进仓库、不进日志
- 测试与 e2e 用 `AA_HOME` 指向临时目录隔离

## 连通性验证（服务端）

- `GET {baseUrl 规范化}/models`（OpenAI 兼容），`Authorization: Bearer {apiKey}`，超时 10s（AbortController）
- 延迟取往返毫秒（等宽字体展示）；失败分类 `network / http / timeout` → 用户可读信息
- 服务端代发，浏览器无 CORS 问题；删除前版方案中的 dev 动态代理

## 前端页面与组件

```
apps/web/src/
  theme/tokens.css             # 原语 + 别名 + 主题规则（main.tsx 引入）
  theme/useTheme.ts
  components/
    Field.tsx|.module.css       # label + input + hint/error 封装
    Button.tsx|.module.css      # primary/secondary、loading 态
    StatusMessage.tsx|.module.css  # 连通性结果：进行中/成功/失败，延迟等宽
    ThemeToggle.tsx|.module.css
  pages/model-settings/
    ModelSettingsPage.tsx|.module.css   # 表单、校验、测试连接、保存
    services/model-config-api.ts        # /api/model-config 客户端（fetch 封装）
    services/model-config.ts            # 领域校验（isHttpUrl 来自 utils/）
  utils/url.ts                 # 与业务无关的通用工具
App.tsx 渲染 ModelSettingsPage
```

- dev 联调：Vite `server.proxy['/api'] → http://127.0.0.1:8787`（目标是自家固定服务，静态代理即可）
- 页面组件经 props 注入 API 客户端（默认真实实现），测试传 fake

## 安全约束（工程层）

- 原始密钥只在 `config-store` / `check` 内部流转，永不作为响应体返回浏览器；界面只展示服务端脱敏串
- 不写入 console 与日志；错误对象不携带 apiKey（Authorization 头不进错误信息）
- 存储靠 OS 文件权限（0600）。诚实水位声明：防其他系统用户读取；不防同用户进程（与 dsh credentials-local 同级声明）。托管级安全（服务端凭据服务、原生安全存储）属后续版本
- 服务监听所有网卡、本阶段无认证：局域网内可读写配置（响应不含原始密钥）；认证与访问控制随 V1.2 服务端能力落地

## 测试方案

- **服务端（vitest）**：config-store（读写、权限、AA_HOME 隔离）、mask、check（注入 fake fetch）、api（临时端口起真实 http 服务 + fetch 断言）
- **前端单元/组件（vitest + RTL）**：表单校验、脱敏展示、连通性状态机（注入 fake API 客户端）、主题切换逻辑
- **e2e（Playwright）**：
  - 三类 spec：`settings.spec.ts`（行为断言）、`tokens.spec.ts`（token 计算样式精确断言，无模型的设计值回归）、`visual-baseline.spec.ts`（视觉验收证据采集，帧集对照 feature 的 visual-acceptance.md）
  - `playwright.config.ts` 自起隔离环境：baseURL `http://127.0.0.1:1430`，`webServer` 数组 = Vite（1430 端口，`AA_PROXY_TARGET` 指向 8899）+ server（`AA_PORT=8899`、`AA_HOME=<mktemp 临时目录>`）；`reuseExistingServer: false`——不与日常 dev（1420/8787 及真实 `~/.asset-agent`）相互干扰，e2e 不污染真实配置
  - 网络隔离：route 拦截 `**/api/model-config/check`，模拟成功（含延迟）、401 失败、网络错误；配置读写走真实服务（临时 AA_HOME，验证真实持久化）
  - 用例：空态引导 → 校验错误 → 修正 → 测试连接成功（延迟显示）→ 保存 → reload 回显脱敏 → 主题切换并持久
  - 安装：`@playwright/test` devDep + `playwright install chromium`

## 交付物

- `apps/server` 最小服务与测试；`apps/web` 页面、tokens、组件与测试
- e2e 三 spec 与视觉验收链路（feature 的 `visual-acceptance.md` 清单与运行记录；规范见 `docs/acceptance.md`）
- 工程规范文档：`docs/frontend.md`（前端）、`docs/acceptance.md`（验收链路）
- root 脚本：`dev`（并行起 server+web）、`dev:server`
- 质量门：仓库根 `pnpm check` 通过（AGENTS.md 通用约定）

## 技术决策记录

- 2026-12-23：样式方案 CSS Modules + 两层 token + clsx（参照 deepseek-harness 实践，用户确认）。
- 2026-12-23：视觉方向「终端骨架 + 书房正文」，浅色书房基调 / 深色终端基调；标题衬线、正文无衬线、数值等宽三线制；强调色墨青 / 终端青。
- 2026-12-23：采用最小本地服务持有配置与密钥（用户选定方案 B；浏览器零密钥、服务端代发连通性、本机私有文件 + OS 权限，对齐 dsh credentials-local 模式与 AGENTS.md「Web 由 Agent Server 持有模型凭据」约定）。前置的浏览器密文存储方案（localStorage + IndexedDB 非导出密钥）与 dev 动态代理方案作废。
- 2026-12-23：最小服务定位为 Agent Server 种子——V1.2 以 Plugin Runtime 重新装配并定义统一客户端接口，本阶段 `/api` 接缝允许演进。
- 2026-12-23：服务端零框架依赖（node:http + Node ≥24 原生类型剥离，代码限可擦除语法）。
- 2026-12-23：测试隔离——服务端注入 fake fetch、前端注入 fake API 客户端、e2e 以 AA_HOME 临时目录 + 路由拦截 check 端点，不依赖外部网络与真实密钥。
- 2026-12-24：视觉验收首轮后修正（V10/I1/V11）：`--aa-warm-600` 加深至 `#6F6C64`（hint 对比）；浅色 pressed 加大步进至 `#08454F` 并加 hover 投影、次按钮 hover 叠 8% 强调色底（hover 反差）；浅色输入框由米灰底改白底＋清晰边框（`bg-inset` 别名更名 `bg-field`，浅色 `#FFFFFF`、新增 `--aa-warm-400` 边框档）。
- 2026-12-24：`request<T>` 与错误信封 `{ error, fields }` 定位为临时形态，不上提共享层——单消费者，且函数体一半是本项目 API 契约而非通用机制（对照 isHttpUrl 的纯算法判定）。V1.2 定义统一 Agent 客户端接口时上提为共享客户端层（client-sdk 方向）并类型化信封，服务端写入与客户端解析两份字符串约定随之统一，删除 HTTP 接口节的临时形态声明。
