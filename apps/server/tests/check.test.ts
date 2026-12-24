import { expect, test } from "vitest";

import { checkConnectivity } from "../src/check.ts";

test("成功时返回往返延迟", async () => {
  const fetchImpl = (async () =>
    new Response(null, { status: 200 })) as typeof fetch;
  const result = await checkConnectivity(
    "https://api.example.com/v1/",
    "sk-test",
    { fetchImpl },
  );
  expect(result.ok).toBe(true);
  if (result.ok) {
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  }
});

test("非 2xx 状态归类为 http 错误", async () => {
  const fetchImpl = (async () =>
    new Response(null, { status: 401 })) as typeof fetch;
  const result = await checkConnectivity("https://api.example.com", "sk-test", {
    fetchImpl,
  });
  expect(result).toEqual({
    ok: false,
    error: { kind: "http", message: "模型服务返回 401" },
  });
});

test("网络异常归类为 network 错误", async () => {
  const fetchImpl = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  const result = await checkConnectivity("https://api.example.com", "sk-test", {
    fetchImpl,
  });
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.kind).toBe("network");
  }
});

test("超时中断归类为 timeout 错误", async () => {
  const fetchImpl: typeof fetch = (async (
    _url: unknown,
    init?: RequestInit,
  ) => {
    return await new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("aborted", "AbortError"));
      });
    });
  }) as typeof fetch;
  const result = await checkConnectivity("https://api.example.com", "sk-test", {
    fetchImpl,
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
  const fetchImpl = (async (url: unknown, init?: RequestInit) => {
    requestedUrl = String(url);
    authHeader =
      (init?.headers as Record<string, string>)["Authorization"] ?? "";
    return new Response(null, { status: 200 });
  }) as typeof fetch;
  await checkConnectivity("https://api.example.com/v1///", "sk-test", {
    fetchImpl,
  });
  expect(requestedUrl).toBe("https://api.example.com/v1/models");
  expect(authHeader).toBe("Bearer sk-test");
});
