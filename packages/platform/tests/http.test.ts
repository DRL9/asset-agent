import { createServer, type Server } from "node:http";

import { afterEach, expect, test, vi } from "vitest";

import { RouteRegistry } from "../src/http.ts";

let server: Server | undefined;

afterEach(async () => {
  if (server) {
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    server = undefined;
  }
});

async function listen(registry: RouteRegistry): Promise<string> {
  server = createServer(registry.toRequestListener());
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
  const response = await fetch(url, {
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

test("路由命中：handler 返回契约响应并 JSON 序列化", async () => {
  const registry = new RouteRegistry();
  registry.registerRoute({
    method: "GET",
    path: "/api/hello",
    handle: async () => ({ status: 200, body: { hello: "world" } }),
  });
  const base = await listen(registry);
  const { status, json } = await jsonFetch(`${base}/api/hello`, "GET");
  expect(status).toBe(200);
  expect(json).toEqual({ hello: "world" });
});

test("未注册路径：404 与既有文案", async () => {
  const registry = new RouteRegistry();
  const base = await listen(registry);
  const { status, json } = await jsonFetch(`${base}/api/unknown`, "GET");
  expect(status).toBe(404);
  expect(json).toEqual({ error: "接口不存在" });
});

test("非法 JSON 体：400 与既有文案", async () => {
  const registry = new RouteRegistry();
  registry.registerRoute({
    method: "PUT",
    path: "/api/echo",
    handle: async (request) => ({
      status: 200,
      body: await request.readJsonBody(),
    }),
  });
  const base = await listen(registry);
  const response = await fetch(`${base}/api/echo`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: "not-json",
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "请求体不是合法 JSON" });
});

test("请求体超限：400 与既有文案", async () => {
  const registry = new RouteRegistry();
  registry.registerRoute({
    method: "PUT",
    path: "/api/echo",
    handle: async (request) => ({
      status: 200,
      body: await request.readJsonBody(),
    }),
  });
  const base = await listen(registry);
  const big = JSON.stringify({ data: "x".repeat(70 * 1024) });
  const response = await fetch(`${base}/api/echo`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: big,
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "请求体过大" });
});

test("handler 未捕获异常：500、消息进日志、不含请求体", async () => {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  const registry = new RouteRegistry();
  registry.registerRoute({
    method: "GET",
    path: "/api/boom",
    handle: async () => {
      throw new Error("boom-detail");
    },
  });
  const base = await listen(registry);
  const { status, json } = await jsonFetch(`${base}/api/boom`, "GET");
  expect(status).toBe(500);
  expect(json).toEqual({ error: "服务内部错误" });
  expect(errorSpy).toHaveBeenCalledTimes(1);
  expect(errorSpy.mock.calls[0]?.[0]).toContain("boom-detail");
  errorSpy.mockRestore();
});

test("路由冲突抛错；注销后可重新注册（回滚语义）", () => {
  const registry = new RouteRegistry();
  const route = {
    method: "GET" as const,
    path: "/api/x",
    handle: async () => ({ status: 200, body: null }),
  };
  registry.registerRoute(route);
  expect(() => registry.registerRoute(route)).toThrow("路由冲突");
  registry.unregisterRoute("GET", "/api/x");
  expect(() => registry.registerRoute(route)).not.toThrow();
  registry.unregisterRoute("GET", "/api/x"); // 不存在时无操作
});
