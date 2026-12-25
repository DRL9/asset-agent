/** HTTP 路由处理——路由空间 /api/providers/openai/*，请求/响应与错误信封沿用 v1.1.1。 */
import type { ProviderService } from "@asset-agent/model-providers";
import type {
  HttpService,
  HttpRequest,
  RouteRegistration,
} from "@asset-agent/platform";

import { validateConfigFields } from "./config.ts";
import { PROVIDER_ID } from "./identity.ts";
import { asRecord, isHttpUrl } from "./utils.ts";

/** 路由空间 = /api/providers/<提供商标识>；后缀与 v1.1.1 的路径一致。 */
const MODEL_CONFIG_PATH = `/api/providers/${PROVIDER_ID}/model-config`;
const CHECK_PATH = `${MODEL_CONFIG_PATH}/check`;

export function registerRoutes(
  http: HttpService,
  provider: ProviderService,
): RouteRegistration[] {
  const routes: RouteRegistration[] = [
    {
      method: "GET",
      path: MODEL_CONFIG_PATH,
      handle: async () => ({ status: 200, body: await provider.loadConfig() }),
    },
    {
      method: "PUT",
      path: MODEL_CONFIG_PATH,
      handle: async (request: HttpRequest) => {
        const parsed = validateConfigFields(await request.readJsonBody());
        if (!parsed.ok) {
          return {
            status: 400,
            body: { error: "配置校验失败", fields: parsed.fields },
          };
        }
        const existing = await provider.loadConfig();
        if (!parsed.value.apiKey && !existing) {
          return {
            status: 400,
            body: { error: "配置校验失败", fields: { apiKey: "请输入密钥" } },
          };
        }
        return { status: 200, body: await provider.saveConfig(parsed.value) };
      },
    },
    {
      method: "POST",
      path: CHECK_PATH,
      handle: async (request: HttpRequest) => {
        const record = asRecord(await request.readJsonBody());
        const baseUrl =
          typeof record.baseUrl === "string" ? record.baseUrl.trim() : "";
        if (baseUrl.length === 0 || !isHttpUrl(baseUrl)) {
          return {
            status: 400,
            body: {
              error: "配置校验失败",
              fields: { baseUrl: "API 地址必须是合法的 http(s) URL" },
            },
          };
        }
        const apiKey =
          typeof record.apiKey === "string" && record.apiKey.trim() !== ""
            ? record.apiKey.trim()
            : undefined;
        const existing = await provider.loadConfig();
        if (!apiKey && !existing) {
          return {
            status: 400,
            body: {
              error: "没有可用的密钥",
              fields: { apiKey: "请输入密钥或先保存配置" },
            },
          };
        }
        return { status: 200, body: await provider.check({ baseUrl, apiKey }) };
      },
    },
  ];
  for (const route of routes) {
    http.registerRoute(route);
  }
  return routes;
}
