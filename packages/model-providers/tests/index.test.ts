import { describe, expect, test } from "vitest";

import { PROVIDER_SERVICE_PREFIX, providerServiceId } from "../src/index.ts";

describe("providerServiceId", () => {
  test("由提供商标识构造前缀服务名", () => {
    expect(providerServiceId("openai")).toBe("provider:openai");
    expect(
      providerServiceId("openai").startsWith(PROVIDER_SERVICE_PREFIX),
    ).toBe(true);
  });

  test("标识规则：小写字母/数字/连字符", () => {
    expect(providerServiceId("a")).toBe("provider:a");
    expect(providerServiceId("provider-9")).toBe("provider:provider-9");
  });

  test("非法标识抛错（含大写、空格、路径段、空串）", () => {
    expect(() => providerServiceId("OpenAI")).toThrow(/提供商标识/);
    expect(() => providerServiceId("my provider")).toThrow(/提供商标识/);
    expect(() => providerServiceId("a/b")).toThrow(/提供商标识/);
    expect(() => providerServiceId("")).toThrow(/提供商标识/);
  });
});
