import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Server } from "node:http";
import { afterEach, expect, test } from "vitest";

import { createApp } from "../src/api.ts";
import { readConfig } from "../src/config-store.ts";

let home: string | undefined;
let server: Server | undefined;

afterEach(async () => {
  await new Promise<void>((resolve) => {
    if (server) {
      server.close(() => resolve());
    } else {
      resolve();
    }
  });
  server = undefined;
  if (home) {
    await rm(home, { recursive: true, force: true });
    home = undefined;
  }
});

async function startApp(fetchImpl?: typeof fetch): Promise<string> {
  home = await mkdtemp(path.join(tmpdir(), "asset-agent-api-"));
  server = createApp({ home, fetchImpl });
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

const VALID = {
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "sk-test-1234567890",
  modelId: "deepseek-chat",
};

test("GET 未保存时返回 null", async () => {
  const base = await startApp();
  const { status, json } = await jsonFetch(`${base}/api/model-config`, "GET");
  expect(status).toBe(200);
  expect(json).toBeNull();
});

test("PUT 保存后返回脱敏视图并落盘", async () => {
  const base = await startApp();
  const { status, json } = await jsonFetch(
    `${base}/api/model-config`,
    "PUT",
    VALID,
  );
  expect(status).toBe(200);
  const view = json as Record<string, unknown>;
  expect(view.baseUrl).toBe(VALID.baseUrl);
  expect(view.modelId).toBe(VALID.modelId);
  expect(view.apiKeyMasked).toBe("sk-••••7890");
  expect(JSON.stringify(view)).not.toContain(VALID.apiKey);
  const stored = await readConfig(home!);
  expect(stored?.apiKey).toBe(VALID.apiKey);
});

test("PUT 省略密钥时保留已存密钥", async () => {
  const base = await startApp();
  await jsonFetch(`${base}/api/model-config`, "PUT", VALID);
  const { status, json } = await jsonFetch(`${base}/api/model-config`, "PUT", {
    baseUrl: "https://api.example.com/v1",
    modelId: "other-model",
  });
  expect(status).toBe(200);
  expect((json as Record<string, unknown>).apiKeyMasked).toBe("sk-••••7890");
  const stored = await readConfig(home!);
  expect(stored?.apiKey).toBe(VALID.apiKey);
  expect(stored?.baseUrl).toBe("https://api.example.com/v1");
});

test("PUT 校验失败返回 400 与字段错误", async () => {
  const base = await startApp();
  const { status, json } = await jsonFetch(`${base}/api/model-config`, "PUT", {
    baseUrl: "abc",
    modelId: "",
  });
  expect(status).toBe(400);
  const body = json as Record<string, unknown>;
  expect(body.fields).toEqual({
    baseUrl: "API 地址必须是合法的 http(s) URL",
    modelId: "请输入模型标识",
  });
});

test("PUT 无密钥且无存量时拒绝保存", async () => {
  const base = await startApp();
  const { status, json } = await jsonFetch(`${base}/api/model-config`, "PUT", {
    baseUrl: "https://api.example.com",
    modelId: "m",
  });
  expect(status).toBe(400);
  expect((json as Record<string, unknown>).fields).toEqual({
    apiKey: "请输入密钥",
  });
});

test("POST check 成功返回延迟", async () => {
  const fakeFetch = (async () =>
    new Response(null, { status: 200 })) as typeof fetch;
  const base = await startApp(fakeFetch);
  await jsonFetch(`${base}/api/model-config`, "PUT", VALID);
  const { status, json } = await jsonFetch(
    `${base}/api/model-config/check`,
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

test("POST check 无任何可用密钥时返回 400", async () => {
  const base = await startApp();
  const { status, json } = await jsonFetch(
    `${base}/api/model-config/check`,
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

test("未知路径返回 404", async () => {
  const base = await startApp();
  const response = await fetch(`${base}/api/unknown`);
  expect(response.status).toBe(404);
});
