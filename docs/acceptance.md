# 验收链路（模型视觉验收）

模型参与的视觉与交互验收规范。代码断言管事实，模型判定管观感；两者分层互补，不互相替代。本文是通用规范；单个 feature 的帧集、验收项与运行记录维护在其目录的 `visual-acceptance.md`。

## 分层原则

| 验收内容 | 承担方 |
| --- | --- |
| 行为正确性（状态切换、文本、回显） | Playwright 断言（feature 自己的 e2e 行为用例） |
| 设计值精确应用（token 色值、字体栈） | 计算样式断言（web 包级 token 回归，无模型、确定性） |
| 观感与意图（色彩气质、层次、一致性、交互反馈） | 模型判定（本文链路） |

## 证据采集

每个 feature 在 `apps/web/e2e/` 维护自己的采集 spec，产出证据帧到 `apps/web/visual-captures/`（gitignore）。帧集由 feature 按其页面状态定义，通常包含两类：

- **静态帧**：各主题 × 关键页面状态（空态、各结果态、回显态）
- **交互帧**：hover、焦点、过渡（中段＋完成）、进行中、错误反馈等关键交互时刻；控件细节类帧可用元素或区域裁剪放大

通用采集约定：截图前等待样式过渡与 dev 模式样式注入完成（过渡时长见 tokens 动效值）；进行中等瞬态经延迟 route 捕获。帧编号与验收项的映射维护在 feature 的 `visual-acceptance.md`。

首个应用示例：v1.1.1 的 `e2e/visual-baseline.spec.ts` 与 `visual-acceptance.md`。

## 验收清单

涉及 UI 视觉的 feature 在其目录维护 `visual-acceptance.md`：

- 逐条验收项带 ID（静态 `V*`、交互 `I*`），每条注明对应证据帧
- 清单是自然语言（判定标准写人话），不写代码

## 判定执行（会话内评审）

1. 采集：运行该 feature 的证据采集 spec（v1.1.1 为 `e2e/visual-baseline.spec.ts`）
2. **视觉转述**：vision-reader 子代理读帧，客观描述所见（具体色值观感、字体特征、布局、控件形态），不做设计判断
3. **判定**：会话模型对照清单逐条给出结构化 verdict：

```
{ "id": "V1", "verdict": "pass | fail | uncertain", "evidence": "帧中所见的具体依据" }
```

4. **红绿规则**：`evidence` 必填（反幻觉，逼模型引用实际所见）；`uncertain` 按 fail 处理，进人工复核
5. **运行记录**：判定结果（日期、逐条 verdict、备注）追加到 feature 的 `visual-acceptance.md`「运行记录」节

## 门禁边界

- 模型判定**不进入 `pnpm check`**：依赖会话与外部模型、有 token 成本、判定非确定——违反「测试不依赖外部网络与密钥」的隔离原则
- 触发时机：**涉及 UI 视觉的 feature 交付前必跑一轮**（AGENTS.md「实现与验证」）；视觉 token 改动后建议重跑对照

## 边界与演进

- 色值为观感估值（±数个色阶）：像素级精确由计算样式断言承担
- 同一帧两次转述措辞会不同、边界项可能摇摆：evidence 锚定 + uncertain=fail 兜底
- 交互观感以关键帧证据判定（有反馈、有过渡、过渡完成）；顺滑度等连续体验项为人工复核
- 第二档（脚本直连视觉模型 API，全自动出报告）待有支持视觉的模型端点后在 `tests/` 落地，清单与 verdict 格式不变
