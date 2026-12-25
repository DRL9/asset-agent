/** 模型配置 API 客户端——页面只经此访问本地服务，密钥只发送、从不展示原始值。 */

/** 服务端装配的提供商（GET /api/providers）。 */
export interface ProviderInfo {
  readonly id: string;
}

export interface ModelConfigView {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly savedAt: string;
  readonly apiKeyMasked: string;
}

export interface ModelConfigSaveInput {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly apiKey?: string;
}

export type ConnectivityResult =
  | { readonly ok: true; readonly latencyMs: number }
  | {
      readonly ok: false;
      readonly error: { readonly kind: string; readonly message: string };
    };

export class ApiError extends Error {
  readonly status: number;
  readonly fields?: Record<string, string>;

  constructor(
    status: number,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export interface ModelConfigApi {
  /** 发现服务端装配的提供商；页面据此构造各提供商的路由。 */
  listProviders(): Promise<readonly ProviderInfo[]>;
  loadConfig(providerId: string): Promise<ModelConfigView | null>;
  saveConfig(
    providerId: string,
    input: ModelConfigSaveInput,
  ): Promise<ModelConfigView>;
  check(
    providerId: string,
    input: {
      baseUrl: string;
      apiKey?: string;
    },
  ): Promise<ConnectivityResult>;
}

const JSON_HEADERS = { "content-type": "application/json" };

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(0, "无法连接到本地服务");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const record = body as Record<string, unknown> | null;
    const message =
      typeof record?.error === "string" ? record.error : "请求失败";
    const fields =
      record?.fields && typeof record.fields === "object"
        ? (record.fields as Record<string, string>)
        : undefined;
    throw new ApiError(response.status, message, fields);
  }
  return body as T;
}

/** 各提供商的路由空间：/api/providers/<id>/model-config（与浏览器发现到的 id 对应）。 */
function modelConfigPath(providerId: string): string {
  return `/api/providers/${providerId}/model-config`;
}

export function createModelConfigApi(): ModelConfigApi {
  return {
    listProviders: () => request("/api/providers", { method: "GET" }),
    loadConfig: (providerId) =>
      request(modelConfigPath(providerId), { method: "GET" }),
    saveConfig: (providerId, input) =>
      request(modelConfigPath(providerId), {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    check: (providerId, input) =>
      request(`${modelConfigPath(providerId)}/check`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
  };
}

export const defaultModelConfigApi = createModelConfigApi();
