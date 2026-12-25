/** ProviderService 实现：配置读写经宿主配置域，连通性经注入的 fetch。 */
import type {
  ModelConfigInput,
  ModelConfigView,
  ProviderService,
} from "@asset-agent/model-providers";
import type { ConfigStoreService } from "@asset-agent/platform";

import { checkConnectivity } from "./check.ts";
import { maskApiKey } from "./mask.ts";
import { presets } from "./presets.ts";
import type { StoredModelConfig } from "./config.ts";

const DOMAIN = "provider-openai";

export function createProvider(
  configStore: ConfigStoreService,
): ProviderService {
  async function readStored(): Promise<StoredModelConfig | null> {
    const value = await configStore.read<unknown>(DOMAIN);
    if (typeof value !== "object" || value === null) {
      return null;
    }
    const record = value as Record<string, unknown>;
    if (
      typeof record.baseUrl !== "string" ||
      typeof record.apiKey !== "string" ||
      typeof record.modelId !== "string" ||
      typeof record.savedAt !== "string"
    ) {
      return null;
    }
    return {
      baseUrl: record.baseUrl,
      apiKey: record.apiKey,
      modelId: record.modelId,
      savedAt: record.savedAt,
    };
  }

  return {
    presets,
    async loadConfig(): Promise<ModelConfigView | null> {
      const stored = await readStored();
      return stored ? toView(stored) : null;
    },
    async saveConfig(input: ModelConfigInput): Promise<ModelConfigView> {
      const stored = await readStored();
      const apiKey = input.apiKey ?? stored?.apiKey;
      if (!apiKey) {
        // 路由层已拦截（无密钥且无存量时 400），此处为防御。
        throw new Error("缺少密钥");
      }
      const next: StoredModelConfig = {
        baseUrl: input.baseUrl,
        modelId: input.modelId,
        apiKey,
        savedAt: new Date().toISOString(),
      };
      await configStore.write(DOMAIN, next);
      return toView(next);
    },
    async check(input: { readonly baseUrl: string; readonly apiKey?: string }) {
      const apiKey = input.apiKey ?? (await readStored())?.apiKey;
      if (!apiKey) {
        // 路由层已拦截（无密钥且无存量时 400），此处为防御。
        throw new Error("没有可用的密钥");
      }
      return checkConnectivity(input.baseUrl, apiKey);
    },
  };
}

function toView(config: StoredModelConfig): ModelConfigView {
  return {
    baseUrl: config.baseUrl,
    modelId: config.modelId,
    savedAt: config.savedAt,
    apiKeyMasked: maskApiKey(config.apiKey),
  };
}
