import { afterEach, expect, test, vi } from "vitest";

import type { ProviderService } from "@asset-agent/model-providers";
import { RouteRegistry, type HttpRequest } from "@asset-agent/platform";
import type { ConfigStoreService } from "@asset-agent/platform";

import { registerRoutes } from "../src/http.ts";
import { createProvider } from "../src/provider.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function makeStore(): ConfigStoreService {
  const data = new Map<string, unknown>();
  return {
    read: async <T>(domain: string) =>
      data.has(domain) ? (data.get(domain) as T) : null,
    write: async <T>(domain: string, value: T) => {
      data.set(domain, value);
    },
  };
}

function makeRequest(
  method: string,
  path: string,
  body?: unknown,
): HttpRequest {
  return {
    method,
    url: new URL(path, "http://localhost"),
    headers: {},
    readJsonBody: async () => body,
  };
}

function makeProvider(): ProviderService {
  return createProvider(makeStore());
}

const VALID = {
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "sk-test-1234567890",
  modelId: "deepseek-chat",
};

async function routeOf(registry: RouteRegistry, method: string, path: string) {
  const route = registry.routes.get(`${method} ${path}`);
  if (!route) {
    throw new Error(`route not found: ${method} ${path}`);
  }
  return route;
}

test("注册三条路由（激活后 provider 服务与路由同在）", () => {
  const registry = new RouteRegistry();
  const routes = registerRoutes(registry, makeProvider());
  expect(routes).toHaveLength(3);
  expect(registry.routes.size).toBe(3);
});

test("GET 未保存时 200 与 null", async () => {
  const registry = new RouteRegistry();
  registerRoutes(registry, makeProvider());
  const route = await routeOf(
    registry,
    "GET",
    "/api/providers/openai/model-config",
  );
  const response = await route.handle(
    makeRequest("GET", "/api/providers/openai/model-config"),
  );
  expect(response).toEqual({ status: 200, body: null });
});

test("PUT 保存成功返回脱敏视图", async () => {
  const registry = new RouteRegistry();
  registerRoutes(registry, makeProvider());
  const route = await routeOf(
    registry,
    "PUT",
    "/api/providers/openai/model-config",
  );
  const response = await route.handle(
    makeRequest("PUT", "/api/providers/openai/model-config", VALID),
  );
  expect(response.status).toBe(200);
  const view = response.body as Record<string, unknown>;
  expect(view.apiKeyMasked).toBe("sk-••••7890");
});

test("PUT 校验失败 400 与字段错误（v1.1.1 文案）", async () => {
  const registry = new RouteRegistry();
  registerRoutes(registry, makeProvider());
  const route = await routeOf(
    registry,
    "PUT",
    "/api/providers/openai/model-config",
  );
  const response = await route.handle(
    makeRequest("PUT", "/api/providers/openai/model-config", {
      baseUrl: "abc",
      modelId: "",
    }),
  );
  expect(response).toEqual({
    status: 400,
    body: {
      error: "配置校验失败",
      fields: {
        baseUrl: "API 地址必须是合法的 http(s) URL",
        modelId: "请输入模型标识",
      },
    },
  });
});

test("PUT 无密钥且无存量 400", async () => {
  const registry = new RouteRegistry();
  registerRoutes(registry, makeProvider());
  const route = await routeOf(
    registry,
    "PUT",
    "/api/providers/openai/model-config",
  );
  const response = await route.handle(
    makeRequest("PUT", "/api/providers/openai/model-config", {
      baseUrl: "https://api.example.com",
      modelId: "m",
    }),
  );
  expect(response).toEqual({
    status: 400,
    body: { error: "配置校验失败", fields: { apiKey: "请输入密钥" } },
  });
});

test("POST check 成功 200", async () => {
  // 被测代码经全局 fetch 出站——stub 之（网络守卫在 setup 中拦截真实出站）
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 200 })),
  );
  const registry = new RouteRegistry();
  registerRoutes(registry, makeProvider());
  const route = await routeOf(
    registry,
    "POST",
    "/api/providers/openai/model-config/check",
  );
  const response = await route.handle(
    makeRequest("POST", "/api/providers/openai/model-config/check", {
      baseUrl: VALID.baseUrl,
      apiKey: "sk-x",
    }),
  );
  expect(response.status).toBe(200);
  expect((response.body as Record<string, unknown>).ok).toBe(true);
});

test("POST check 无任何密钥 400（v1.1.1 文案）", async () => {
  const registry = new RouteRegistry();
  registerRoutes(registry, makeProvider());
  const route = await routeOf(
    registry,
    "POST",
    "/api/providers/openai/model-config/check",
  );
  const response = await route.handle(
    makeRequest("POST", "/api/providers/openai/model-config/check", {
      baseUrl: "https://api.example.com",
    }),
  );
  expect(response).toEqual({
    status: 400,
    body: {
      error: "没有可用的密钥",
      fields: { apiKey: "请输入密钥或先保存配置" },
    },
  });
});
