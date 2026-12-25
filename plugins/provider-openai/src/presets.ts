import type { PresetProvider } from "@asset-agent/model-providers";

/** 预设提供商（OpenAI 兼容端点）：名称＋默认地址，不含用户数据。 */
export const presets: readonly PresetProvider[] = [
  { id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1" },
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1" },
  { id: "moonshot", name: "Moonshot", baseUrl: "https://api.moonshot.cn/v1" },
  {
    id: "qwen",
    name: "Qwen",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  },
];
