/** OpenAI 兼容提供商插件：v1.1.1 行为的插件化承载（首个真实插件）。 */
import { providerServiceId } from "@asset-agent/model-providers";
import type { Context, Plugin } from "@asset-agent/plugin-runtime";
import {
  SERVICE_CONFIG_STORE,
  SERVICE_HTTP,
  type ConfigStoreService,
  type HttpService,
  type RouteRegistration,
} from "@asset-agent/platform";

import { PROVIDER_ID } from "./identity.ts";
import { registerRoutes } from "./http.ts";
import { createProvider } from "./provider.ts";

export function createProviderOpenaiPlugin(): Plugin {
  let http: HttpService | undefined;
  let routes: RouteRegistration[] = [];

  return {
    declaration: {
      id: "provider-openai",
      dependencies: [SERVICE_HTTP, SERVICE_CONFIG_STORE],
      provides: [providerServiceId(PROVIDER_ID)],
    },
    activate(context: Context): void {
      http = context.getService<HttpService>(SERVICE_HTTP);
      const configStore =
        context.getService<ConfigStoreService>(SERVICE_CONFIG_STORE);
      const provider = createProvider(configStore);
      context.registerService(providerServiceId(PROVIDER_ID), provider);
      routes = registerRoutes(http, provider);
    },
    release(): void {
      // 回滚/停止时注销自己挂的路由（当它没来过）。
      for (const route of routes) {
        http?.unregisterRoute(route.method, route.path);
      }
      routes = [];
    },
  };
}
