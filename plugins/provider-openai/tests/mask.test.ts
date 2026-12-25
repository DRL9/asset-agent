import { expect, test } from "vitest";

import { maskApiKey } from "../src/mask.ts";

test("长密钥保留首尾各若干位", () => {
  expect(maskApiKey("sk-test-1234567890")).toBe("sk-••••7890");
});

test("过短密钥完全隐藏", () => {
  expect(maskApiKey("short")).toBe("••••");
});

test("边界长度 8 开始保留首尾", () => {
  expect(maskApiKey("12345678")).toBe("123••••5678");
});
