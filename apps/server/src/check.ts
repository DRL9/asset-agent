/** 连通性验证——服务端代发，浏览器不直接接触模型服务。 */
import { normalizeBaseUrl } from "./utils.ts";

export type ConnectivityResult =
  | { readonly ok: true; readonly latencyMs: number }
  | {
      readonly ok: false;
      readonly error: {
        readonly kind: "network" | "http" | "timeout";
        readonly message: string;
      };
    };

export interface CheckOptions {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export async function checkConnectivity(
  baseUrl: string,
  apiKey: string,
  options: CheckOptions = {},
): Promise<ConnectivityResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `${normalizeBaseUrl(baseUrl)}/models`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = performance.now();
  try {
    const response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        error: { kind: "http", message: `模型服务返回 ${response.status}` },
      };
    }
    // 成功路径只关心状态与延迟，取消响应体以释放连接。
    void response.body?.cancel().catch(() => {});
    return { ok: true, latencyMs: Math.round(performance.now() - startedAt) };
  } catch {
    if (controller.signal.aborted) {
      return {
        ok: false,
        error: {
          kind: "timeout",
          message: `连接超时（${Math.round(timeoutMs / 1000)} 秒）`,
        },
      };
    }
    return {
      ok: false,
      error: {
        kind: "network",
        message: "无法连接到模型服务，请检查地址与网络",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
