/** 宿主装配：注册平台能力服务 → 启动运行时 → 挂 HTTP 监听。 */
import { createServer, type Server } from "node:http";

import { PROVIDER_SERVICE_PREFIX } from "@asset-agent/model-providers";
import {
  createRuntime,
  type Runtime,
  type StartupReport,
} from "@asset-agent/plugin-runtime";
import {
  createFileConfigStore,
  RouteRegistry,
  type RouteRegistration,
  SERVICE_CONFIG_STORE,
  SERVICE_HTTP,
} from "@asset-agent/platform";

import { createAssembly } from "./assembly.ts";

export interface Host {
  readonly server: Server;
  readonly runtime: Runtime;
  start(): Promise<StartupReport>;
  stop(): Promise<void>;
}

/**
 * 提供商聚合路由：枚举已注册的 provider:* 服务，浏览器据此发现提供商。
 * 加一个提供商插件，此路由零改动——列表随装配增长。
 */
export function mountProviderIndexRoute(
  routes: RouteRegistry,
  runtime: Runtime,
): RouteRegistration {
  const route: RouteRegistration = {
    method: "GET",
    path: "/api/providers",
    handle: async () => ({
      status: 200,
      body: runtime
        .listServices(PROVIDER_SERVICE_PREFIX)
        .map((name) => ({ id: name.slice(PROVIDER_SERVICE_PREFIX.length) })),
    }),
  };
  routes.registerRoute(route);
  return route;
}

export function createHost(home: string): Host {
  const routes = new RouteRegistry();
  const runtime = createRuntime(createAssembly());
  // 宿主服务在插件激活前注册；运行时对宿主服务只记账、不管生命周期
  runtime.registerService(SERVICE_HTTP, routes);
  runtime.registerService(SERVICE_CONFIG_STORE, createFileConfigStore(home));
  mountProviderIndexRoute(routes, runtime);

  const server = createServer(routes.toRequestListener());
  return {
    server,
    runtime,
    start: () => runtime.start(),
    stop: () => runtime.stop(),
  };
}
