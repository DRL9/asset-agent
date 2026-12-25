/**
 * 提供商扩展点契约——中立归属（不住任何实现者的包）：
 * 任何提供商插件实现它，插件之间互不依赖。
 */

/**
 * 提供商扩展点的服务名前缀：每个提供商注册为 `provider:<提供商标识>`。
 * 单个服务名只容一个注册者，多提供商并存靠前缀命名空间区分。
 */
export const PROVIDER_SERVICE_PREFIX = "provider:";

/** 提供商标识规则：小写字母/数字/连字符（兼作路由空间 /api/providers/<id> 的路径段）。 */
const PROVIDER_ID_PATTERN = /^[a-z0-9-]+$/;

/** 由提供商标识构造服务名，如 providerServiceId("openai") → "provider:openai"。 */
export function providerServiceId(providerId: string): string {
  if (!PROVIDER_ID_PATTERN.test(providerId)) {
    throw new Error(`提供商标识须为小写字母、数字或连字符: "${providerId}"`);
  }
  return `${PROVIDER_SERVICE_PREFIX}${providerId}`;
}

/** 预设提供商：名称＋默认地址，不含用户数据。 */
export interface PresetProvider {
  readonly id: string;
  readonly name: string;
  readonly baseUrl: string;
}

/** 配置视图：密钥只以脱敏形式出现。 */
export interface ModelConfigView {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly savedAt: string;
  readonly apiKeyMasked: string;
}

/** 保存输入：apiKey 留空＝保留存量密钥。 */
export interface ModelConfigInput {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly apiKey?: string;
}

export type ConnectivityResult =
  | { readonly ok: true; readonly latencyMs: number }
  | {
      readonly ok: false;
      readonly error: {
        readonly kind: "network" | "http" | "timeout";
        readonly message: string;
      };
    };

/** 提供商能力契约：预设、配置读写、连通性验证。 */
export interface ProviderService {
  readonly presets: readonly PresetProvider[];
  loadConfig(): Promise<ModelConfigView | null>;
  saveConfig(input: ModelConfigInput): Promise<ModelConfigView>;
  check(input: {
    readonly baseUrl: string;
    readonly apiKey?: string;
  }): Promise<ConnectivityResult>;
}
