/** 模型配置表单的领域类型与校验（与服务端规则保持一致）。 */
import { isHttpUrl } from "@/utils/url.ts";

export interface ModelConfigForm {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly modelId: string;
}

/** hasStoredKey 为真时密钥可留空（保存时保留已存密钥）。 */
export function validateModelConfigForm(
  form: ModelConfigForm,
  hasStoredKey: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const baseUrl = form.baseUrl.trim();
  if (baseUrl.length === 0) {
    errors.baseUrl = "请输入 API 地址";
  } else if (!isHttpUrl(baseUrl)) {
    errors.baseUrl = "API 地址必须是合法的 http(s) URL";
  }
  if (form.modelId.trim().length === 0) {
    errors.modelId = "请输入模型标识";
  }
  if (!hasStoredKey && form.apiKey.trim().length === 0) {
    errors.apiKey = "请输入密钥";
  }
  return errors;
}
