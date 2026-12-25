# 前端工程规范

面向 `apps/web`（及复用同一 GUI 的 `apps/native`）的前端工程与 UI 规范。视觉方向与 token 取值随 feature 的 design 文档演进；本文是落地规范，新增界面按此扩展。

## 目录职责

```
apps/web/
  index.html             # 入口：head 内联主题 bootstrap（防 FOUC）、root 挂载点
  src/main.tsx           # 应用挂载：React root ＋ 引入 theme/tokens.css
  src/App.tsx            # 根组件：页面装配点（路由出现前的页面切换处）
  vite.config.ts         # dev（1420 端口、/api 代理）与 vitest 配置
  playwright.config.ts   # e2e：hermetic webServer 数组（vite:1430 ＋ server:8899 临时 AA_HOME）
  e2e/                   # Playwright（跨浏览器边界；单元/组件测试不在这里）
    settings.spec.ts     # 行为断言——feature 的用户流程
    tokens.spec.ts       # token 计算样式精确断言——全局设计值回归
    visual-baseline.spec.ts  # 视觉验收证据采集——feature 的帧集（产物入 visual-captures/）
  src/
    theme/               # 共享层·主题能力（tokens.css：两层 token＋双主题＋基础样式；useTheme.ts：运行时）
    components/          # 共享层·跨页面通用组件（.tsx ＋ .module.css 同目录，命名导出）
    pages/<功能>/         # 功能目录·页面专属单元全收拢：页面＋样式＋同目录 *.test.tsx，
    │                    # 以及 services/（领域校验与 API 客户端）、将来的 hooks/、constants/
    utils/               # 共享层·与业务无关的通用工具
    test/setup.ts        # vitest setup（RTL 清理、jest-dom）
  visual-captures/       # 视觉验收证据帧（e2e 产物，gitignored）
```

测试归属：单元/组件测试与被测文件同目录（`*.test.ts(x)`，vitest 只收集 `src/**`）；跨浏览器边界的验证进 `e2e/`。共享层与功能目录的取舍按「组织与抽象原则」判定。

导入约定按模块边界划分：功能模块内部（`pages/<功能>/` 下 services/hooks/constants 等互引）用相对路径（`./`、`../`，一两层内直观，且功能目录整体移动时内部引用不变）；跨模块引用（各功能目录 ↔ 共享层 `components/theme/utils`、功能目录之间）一律 `@/`（映射 `src/`，vite alias 与 tsconfig paths 双侧配置）。

## 组织与抽象原则

- **目录按能力切，不按技术种类切**：`components/pages/services/theme` 全是职责名；不建 `hooks/` 这类按实现技术命名的目录。`useTheme` 的本体是主题能力的行为层，Hook 只是实现形态。多个真正无归属的通用 Hook 出现时再议。
- **平台原语优先于手写机制**：能用浏览器/Node 原语替代的手写机制优先消解（例：以 DOM 自定义事件替代手写发布订阅——`html[data-theme]` 即共享状态，事件即变更广播）。确需自建的机制，等第二个真实消费者出现再提取抽象。
- **通用与业务分文件**：与业务无关的工具（校验、规范化、收窄）进各包 `utils/`；跨包重复的通用件先注释互指并记录上提触发点（第三个消费者，或架构层到位——如 V1.2 统一客户端层），不为少量函数引入共享包构建链。
- **页面专属收拢、复用上提**：页面专属单元收拢在功能目录内；获得跨功能复用，或按规范交付意图即为共享层（如组件规范交付物）时，上提到 `components/`、`utils/`、`theme/` 等共享目录。

## 样式

- CSS Modules：组件样式写在同目录 `Xxx.module.css`，类名经 `styles.xxx` 引用
- 条件类名用 clsx；禁止内联 style（动态值除外）
- 组件只消费 `--aa-` 语义别名与尺寸/动效 token；禁止字面量色值、禁止直接引用原语层
- 主题：`html[data-theme="light" | "dark"]` 切换即别名重指向；初始主题由 `index.html` 内联脚本设定（防 FOUC）；显式选择存 `localStorage['aa.theme']`，未选择时跟随系统
- 动效尊重 `prefers-reduced-motion`（tokens.css 全局规则）

## 组件

- 组件 PascalCase、命名导出；hooks `useXxx`
- 表单控件受控，label 与控件经 `htmlFor` 显式关联
- 错误提示：`aria-describedby` + `aria-invalid`，错误文本容器 `role="alert"`
- 异步状态反馈区 `role="status"` + `aria-live="polite"`
- 不移除焦点样式：全局 `:focus-visible` 使用 `--aa-focus-ring`
- 数值、时间戳、代码一律等宽字体（`--aa-font-mono`）

## 数据与外部交互

- 页面不直接 `fetch`：统一经功能目录 `services/` 的 API 客户端；页面经 props 接收客户端实现（测试传 fake）
- 密钥只在 API 客户端与服务端流转：界面只展示服务端脱敏串，不写入 console 与日志

## 测试

- 单元/组件：vitest + RTL；API 客户端经 props 注入 fake（页面测试），出站 fetch 用 `vi.stubGlobal` 伪造——测试不碰真实网络
- e2e：Playwright；`webServer` 数组自起隔离环境（独立端口 + 临时 `AA_HOME`），连通性类请求在浏览器层路由拦截——不依赖外部网络与真实密钥
- 质量门：仓库根 `pnpm check`（format:check / lint / typecheck / test）
