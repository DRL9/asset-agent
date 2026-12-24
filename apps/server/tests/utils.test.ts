import { expect, test } from "vitest";

import { asRecord, isHttpUrl, normalizeBaseUrl } from "../src/utils.ts";

test("isHttpUrl 接受 http/https，拒绝其他协议与非 URL", () => {
  expect(isHttpUrl("https://api.deepseek.com/v1")).toBe(true);
  expect(isHttpUrl("http://127.0.0.1:8787")).toBe(true);
  expect(isHttpUrl("ftp://example.com")).toBe(false);
  expect(isHttpUrl("not-a-url")).toBe(false);
  expect(isHttpUrl("")).toBe(false);
});

test("normalizeBaseUrl 去空白与结尾斜杠", () => {
  expect(normalizeBaseUrl("  https://api.example.com/v1/// ")).toBe(
    "https://api.example.com/v1",
  );
  expect(normalizeBaseUrl("https://api.example.com")).toBe(
    "https://api.example.com",
  );
});

test("asRecord 宽容收窄 JSON 解析结果", () => {
  expect(asRecord({ baseUrl: "x" })).toEqual({ baseUrl: "x" });
  expect(asRecord(null)).toEqual({});
  expect(asRecord("string")).toEqual({});
  expect(asRecord(42)).toEqual({});
});
