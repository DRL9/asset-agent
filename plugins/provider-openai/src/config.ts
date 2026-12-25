/** 模型配置的领域类型与校验（v1.1.1 语义迁移）。 */
import { asRecord, isHttpUrl } from "./utils.ts";

/** 落盘的完整配置（含原始密钥，仅存在于服务端配置域）。 */
export interface StoredModelConfig {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly modelId: string;
  readonly savedAt: string;
}

export interface ConfigInput {
  readonly baseUrl: string;
  readonly modelId: string;
  readonly apiKey?: string;
}

export function validateConfigFields(
  body: unknown,
):
  | { ok: true; value: ConfigInput }
  | { ok: false; fields: Record<string, string> } {
  const record = asRecord(body);
  const baseUrl =
    typeof record.baseUrl === "string" ? record.baseUrl.trim() : "";
  const modelId =
    typeof record.modelId === "string" ? record.modelId.trim() : "";
  const apiKey = typeof record.apiKey === "string" ? record.apiKey.trim() : "";
  const fields: Record<string, string> = {};
  if (baseUrl.length === 0) {
    fields.baseUrl = "请输入 API 地址";
  } else if (!isHttpUrl(baseUrl)) {
    fields.baseUrl = "API 地址必须是合法的 http(s) URL";
  }
  if (modelId.length === 0) {
    fields.modelId = "请输入模型标识";
  }
  if (Object.keys(fields).length > 0) {
    return { ok: false, fields };
  }
  return {
    ok: true,
    value: { baseUrl, modelId, ...(apiKey ? { apiKey } : {}) },
  };
}
