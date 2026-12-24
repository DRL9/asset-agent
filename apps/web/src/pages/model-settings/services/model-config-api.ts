/** 模型配置 API 客户端——页面只经此访问本地服务，密钥只发送、从不展示原始值。 */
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
  load(): Promise<ModelConfigView | null>;
  save(input: ModelConfigSaveInput): Promise<ModelConfigView>;
  check(input: {
    baseUrl: string;
    apiKey?: string;
  }): Promise<ConnectivityResult>;
}

const JSON_HEADERS = { "content-type": "application/json" };

async function request<T>(
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(path, init);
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

export function createModelConfigApi(
  fetchImpl: typeof fetch = fetch,
): ModelConfigApi {
  return {
    load: () => request("/api/model-config", { method: "GET" }, fetchImpl),
    save: (input) =>
      request(
        "/api/model-config",
        {
          method: "PUT",
          headers: JSON_HEADERS,
          body: JSON.stringify(input),
        },
        fetchImpl,
      ),
    check: (input) =>
      request(
        "/api/model-config/check",
        {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify(input),
        },
        fetchImpl,
      ),
  };
}

export const defaultModelConfigApi = createModelConfigApi();
