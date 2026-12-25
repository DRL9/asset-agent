import { expect, test } from "vitest";

import { validateConfigFields } from "../src/config.ts";

test("合法输入通过并去除首尾空白", () => {
  const result = validateConfigFields({
    baseUrl: "  https://api.deepseek.com/v1  ",
    modelId: "deepseek-chat",
    apiKey: " sk-test ",
  });
  expect(result).toEqual({
    ok: true,
    value: {
      baseUrl: "https://api.deepseek.com/v1",
      modelId: "deepseek-chat",
      apiKey: "sk-test",
    },
  });
});

test("校验失败返回字段错误（v1.1.1 文案）", () => {
  const result = validateConfigFields({ baseUrl: "abc", modelId: "" });
  expect(result).toEqual({
    ok: false,
    fields: {
      baseUrl: "API 地址必须是合法的 http(s) URL",
      modelId: "请输入模型标识",
    },
  });
});

test("空密钥不进入校验结果（保留存量语义）", () => {
  const result = validateConfigFields({
    baseUrl: "https://x",
    modelId: "m",
    apiKey: "  ",
  });
  expect(result).toEqual({
    ok: true,
    value: { baseUrl: "https://x", modelId: "m" },
  });
});
