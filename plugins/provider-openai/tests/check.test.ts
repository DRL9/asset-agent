import { afterEach, expect, test, vi } from "vitest";

import { checkConnectivity } from "../src/check.ts";

// 出站请求经 stub 的全局 fetch 伪造（网络守卫在 setup 中拦截真实出站）。
afterEach(() => {
  vi.unstubAllGlobals();
});

test("成功时返回往返延迟", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 200 })),
  );
  const result = await checkConnectivity(
    "https://api.example.com/v1/",
    "sk-test",
  );
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  }
});

test("非 2xx 状态归类为 http 错误", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 401 })),
  );
  const result = await checkConnectivity("https://api.example.com", "sk-test");
  expect(result).toEqual({
    ok: false,
    error: { kind: "http", message: "模型服务返回 401" },
  });
});

test("网络异常归类为 network 错误", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("fetch failed");
    }),
  );
  const result = await checkConnectivity("https://api.example.com", "sk-test");
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.kind).toBe("network");
  }
});

test("超时中断归类为 timeout 错误", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    ),
  );
  const result = await checkConnectivity("https://api.example.com", "sk-test", {
    timeoutMs: 50,
  });
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.kind).toBe("timeout");
  }
});

test("请求头携带密钥且地址规范化", async () => {
  let requestedUrl = "";
  let authHeader = "";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      requestedUrl = String(url);
      authHeader =
        (init?.headers as Record<string, string>)["Authorization"] ?? "";
      return new Response(null, { status: 200 });
    }),
  );
  await checkConnectivity("https://api.example.com/v1///", "sk-test");
  expect(requestedUrl).toBe("https://api.example.com/v1/models");
  expect(authHeader).toBe("Bearer sk-test");
});
