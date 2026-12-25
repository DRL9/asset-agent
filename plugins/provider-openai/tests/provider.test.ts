import { afterEach, expect, test, vi } from "vitest";

import type { ConfigStoreService } from "@asset-agent/platform";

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

test("未保存时 loadConfig 返回 null", async () => {
  const provider = createProvider(makeStore());
  expect(await provider.loadConfig()).toBeNull();
});

test("保存返回脱敏视图，原始密钥留在配置域", async () => {
  const store = makeStore();
  const provider = createProvider(store);
  const view = await provider.saveConfig({
    baseUrl: "https://api.deepseek.com/v1",
    modelId: "deepseek-chat",
    apiKey: "sk-test-1234567890",
  });
  expect(view.apiKeyMasked).toBe("sk-••••7890");
  expect(JSON.stringify(view)).not.toContain("sk-test-1234567890");
  const stored = await store.read<{ apiKey: string }>("provider-openai");
  expect(stored?.apiKey).toBe("sk-test-1234567890");
});

test("保存留空密钥时保留存量", async () => {
  const store = makeStore();
  const provider = createProvider(store);
  await provider.saveConfig({
    baseUrl: "https://api.deepseek.com/v1",
    modelId: "deepseek-chat",
    apiKey: "sk-test-1234567890",
  });
  const view = await provider.saveConfig({
    baseUrl: "https://api.example.com/v1",
    modelId: "other",
  });
  expect(view.apiKeyMasked).toBe("sk-••••7890");
  const stored = await store.read<{ apiKey: string; baseUrl: string }>(
    "provider-openai",
  );
  expect(stored?.apiKey).toBe("sk-test-1234567890");
  expect(stored?.baseUrl).toBe("https://api.example.com/v1");
});

test("check 省略密钥时回退到存量密钥", async () => {
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      requests.push((init?.headers as Record<string, string>)["Authorization"]);
      return new Response(null, { status: 200 });
    }),
  );
  const provider = createProvider(makeStore());
  await provider.saveConfig({
    baseUrl: "https://api.deepseek.com/v1",
    modelId: "deepseek-chat",
    apiKey: "sk-stored-key",
  });
  const result = await provider.check({
    baseUrl: "https://api.deepseek.com/v1",
  });
  expect(result.ok).toBe(true);
  expect(requests).toEqual(["Bearer sk-stored-key"]);
});

test("check 无任何密钥可用时抛错（路由层已拦截，防御）", async () => {
  const provider = createProvider(makeStore());
  await expect(provider.check({ baseUrl: "https://x" })).rejects.toThrow(
    "没有可用的密钥",
  );
});
