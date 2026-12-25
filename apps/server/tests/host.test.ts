import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Server } from "node:http";
import { createServer } from "node:http";
import { afterEach, expect, test, vi } from "vitest";

import { providerServiceId } from "@asset-agent/model-providers";
import { createRuntime, type Plugin } from "@asset-agent/plugin-runtime";
import {
  createFileConfigStore,
  RouteRegistry,
  SERVICE_CONFIG_STORE,
  SERVICE_HTTP,
  type ConfigStoreService,
  type HttpService,
} from "@asset-agent/platform";
import { createProviderOpenaiPlugin } from "@asset-agent/provider-openai";

import { createHost, mountProviderIndexRoute, type Host } from "../src/host.ts";

// 测试自己驱动本机被测服务用这个引用（模块加载时捕获；stub 只影响被测代码解析到的全局 fetch）
const realFetch = globalThis.fetch;

let home: string | undefined;
let host: Host | undefined;
let server: Server | undefined;

afterEach(async () => {
  vi.unstubAllGlobals();
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    server = undefined;
  }
  if (host) {
    await host.runtime.stop();
    host = undefined;
  }
  if (home) {
    await rm(home, { recursive: true, force: true });
    home = undefined;
  }
});

async function startHost(): Promise<string> {
  home = await mkdtemp(path.join(tmpdir(), "asset-agent-host-"));
  host = createHost(home);
  const report = await host.runtime.start();
  expect(report.activated).toEqual(["provider-openai"]);
  server = host.server;
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const address = server!.address();
  if (typeof address === "object" && address !== null) {
    return `http://127.0.0.1:${address.port}`;
  }
  throw new Error("unexpected listen address");
}

async function jsonFetch(
  url: string,
  method: string,
  body?: unknown,
): Promise<{ status: number; json: unknown }> {
  const response = await realFetch(url, {
    method,
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    json: await response.json().catch(() => null),
  };
}

const VALID = {
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "sk-test-1234567890",
  modelId: "deepseek-chat",
};

test("GET 未保存时返回 null", async () => {
  const base = await startHost();
  const { status, json } = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "GET",
  );
  expect(status).toBe(200);
  expect(json).toBeNull();
});

test("PUT 保存后返回脱敏视图，GET 回读一致", async () => {
  const base = await startHost();
  const put = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "PUT",
    VALID,
  );
  expect(put.status).toBe(200);
  const view = put.json as Record<string, unknown>;
  expect(view.apiKeyMasked).toBe("sk-••••7890");
  expect(JSON.stringify(view)).not.toContain(VALID.apiKey);

  const get = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "GET",
  );
  expect(get.status).toBe(200);
  expect((get.json as Record<string, unknown>).apiKeyMasked).toBe(
    "sk-••••7890",
  );
});

test("PUT 省略密钥时保留存量", async () => {
  const base = await startHost();
  await jsonFetch(`${base}/api/providers/openai/model-config`, "PUT", VALID);
  const { status, json } = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "PUT",
    {
      baseUrl: "https://api.example.com/v1",
      modelId: "other",
    },
  );
  expect(status).toBe(200);
  expect((json as Record<string, unknown>).apiKeyMasked).toBe("sk-••••7890");
});

test("PUT 校验失败返回 400 与字段错误（v1.1.1 文案）", async () => {
  const base = await startHost();
  const { status, json } = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "PUT",
    {
      baseUrl: "abc",
      modelId: "",
    },
  );
  expect(status).toBe(400);
  expect((json as Record<string, unknown>).fields).toEqual({
    baseUrl: "API 地址必须是合法的 http(s) URL",
    modelId: "请输入模型标识",
  });
});

test("POST check 成功返回延迟（出站 fetch 经 stub）", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 200 })),
  );
  const base = await startHost();
  await jsonFetch(`${base}/api/providers/openai/model-config`, "PUT", VALID);
  const { status, json } = await jsonFetch(
    `${base}/api/providers/openai/model-config/check`,
    "POST",
    {
      baseUrl: VALID.baseUrl,
    },
  );
  expect(status).toBe(200);
  const result = json as Record<string, unknown>;
  expect(result.ok).toBe(true);
  expect(typeof result.latencyMs).toBe("number");
});

test("POST check 无任何密钥时返回 400", async () => {
  const base = await startHost();
  const { status, json } = await jsonFetch(
    `${base}/api/providers/openai/model-config/check`,
    "POST",
    {
      baseUrl: "https://api.example.com",
    },
  );
  expect(status).toBe(400);
  expect((json as Record<string, unknown>).fields).toEqual({
    apiKey: "请输入密钥或先保存配置",
  });
});

test("GET /api/providers 列出装配的提供商", async () => {
  const base = await startHost();
  const { status, json } = await jsonFetch(`${base}/api/providers`, "GET");
  expect(status).toBe(200);
  expect(json).toEqual([{ id: "openai" }]);
});

test("未知路径返回 404", async () => {
  const base = await startHost();
  const response = await fetch(`${base}/api/unknown`);
  expect(response.status).toBe(404);
});

test("停止后路由注销（插件 release 生效）", async () => {
  const base = await startHost();
  await host!.runtime.stop();
  const { status, json } = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "GET",
  );
  expect(status).toBe(404);
  expect(json).toEqual({ error: "接口不存在" });
  // 宿主聚合路由保留：停止后提供商列表为空（插件服务已注销）
  const index = await jsonFetch(`${base}/api/providers`, "GET");
  expect(index.status).toBe(200);
  expect(index.json).toEqual([]);
  host = undefined; // afterEach 不再重复 stop
});

test("第二个提供商插件并存：服务与路由空间互不冲突", async () => {
  // 加一个提供商＝加一个插件条目；宿主与既有插件零改动
  const fake: Plugin = {
    declaration: {
      id: "provider-fake",
      dependencies: [SERVICE_HTTP, SERVICE_CONFIG_STORE],
      provides: [providerServiceId("fake")],
    },
    activate(context) {
      const http = context.getService<HttpService>(SERVICE_HTTP);
      context.getService<ConfigStoreService>(SERVICE_CONFIG_STORE);
      context.registerService(providerServiceId("fake"), { presets: [] });
      http.registerRoute({
        method: "GET",
        path: "/api/providers/fake/model-config",
        handle: async () => ({ status: 200, body: null }),
      });
    },
  };

  const home2 = await mkdtemp(path.join(tmpdir(), "asset-agent-coexist-"));
  const routes = new RouteRegistry();
  const runtime = createRuntime([
    { plugin: createProviderOpenaiPlugin(), required: true },
    { plugin: fake, required: true },
  ]);
  runtime.registerService(SERVICE_HTTP, routes);
  runtime.registerService(SERVICE_CONFIG_STORE, createFileConfigStore(home2));
  mountProviderIndexRoute(routes, runtime);
  const report = await runtime.start();
  expect(report.activated).toEqual(["provider-openai", "provider-fake"]);

  const server = createServer(routes.toRequestListener());
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const base = `http://127.0.0.1:${(address as { port: number }).port}`;

  const index = await jsonFetch(`${base}/api/providers`, "GET");
  expect(index.json).toEqual([{ id: "fake" }, { id: "openai" }]);
  // 两个插件各自的路由空间独立可用
  const openaiConfig = await jsonFetch(
    `${base}/api/providers/openai/model-config`,
    "GET",
  );
  expect(openaiConfig.status).toBe(200);
  expect(openaiConfig.json).toBeNull();
  const fakeConfig = await jsonFetch(
    `${base}/api/providers/fake/model-config`,
    "GET",
  );
  expect(fakeConfig.status).toBe(200);

  await runtime.stop();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(home2, { recursive: true, force: true });
});
